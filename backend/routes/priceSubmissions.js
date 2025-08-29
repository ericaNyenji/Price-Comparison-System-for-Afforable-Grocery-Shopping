const express = require('express');
const router = express.Router();
const db = require('../db');
const jwt = require('jsonwebtoken');

let io;

// Initialize socket.io
const initializeSocket = (socketIO) => {
    io = socketIO;
};

// Submit a new price update request
router.post('/', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Access token is required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY || "defaultSecretKey");
        const { product_id, location_id, new_price, evidence_url } = req.body;

        // Check if user is a customer
        if (decoded.role !== 'customer') {
            return res.status(403).json({ error: 'Only customers can submit price updates' });
        }

        // Get product and customer details for the notification
        const [product] = await db.query('SELECT product_name FROM products WHERE product_id = ?', [product_id]);
        const [customer] = await db.query('SELECT username FROM customers WHERE user_id = ?', [decoded.userId]);

        // Insert the submission
        const [result] = await db.query(
            `INSERT INTO price_submissions 
            (customer_id, product_id, location_id, new_price, evidence_url, status) 
            VALUES (?, ?, ?, ?, ?, 'pending')`,
            [decoded.userId, product_id, location_id, new_price, evidence_url]
        );

        // Get the newly created submission with all details
        const [newSubmission] = await db.query(`
            SELECT 
                ps.*,
                p.product_name,
                c.username as customer_name,
                pr.price as current_price
            FROM price_submissions ps
            JOIN products p ON ps.product_id = p.product_id
            JOIN customers c ON ps.customer_id = c.user_id
            JOIN prices pr ON ps.product_id = pr.product_id AND ps.location_id = pr.location_id
            WHERE ps.submission_id = ?
        `, [result.insertId]);

        // Emit event to the owner's room
        if (io) {
            io.to(`owner_${location_id}`).emit('newPriceSubmission', {
                submission: newSubmission[0],
                message: `New price submission for ${product[0].product_name} from ${customer[0].username}`
            });
        }

        res.status(201).json({
            message: 'Price update submitted successfully',
            submission_id: result.insertId
        });
    } catch (error) {
        console.error('Error submitting price update:', error);
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired', 
                message: 'Please log in again' 
            });
        }
        res.status(500).json({ error: 'Failed to submit price update' });
    }
});

// Get pending submissions for a location (for owners)
router.get('/pending/:locationId', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Access token is required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY || "defaultSecretKey");
        const locationId = req.params.locationId;

        // Check if user is an owner of this location
        const [owner] = await db.query(
            'SELECT * FROM owners WHERE user_id = ? AND location_id = ?',
            [decoded.userId, locationId]
        );

        if (!owner.length) {
            return res.status(403).json({ error: 'Not authorized to view submissions for this location' });
        }

        // Get pending submissions with product and customer details
        const [submissions] = await db.query(`
            SELECT 
                ps.*,
                p.product_name,
                c.username as customer_name,
                pr.price as current_price
            FROM price_submissions ps
            JOIN products p ON ps.product_id = p.product_id
            JOIN customers c ON ps.customer_id = c.user_id
            JOIN prices pr ON ps.product_id = pr.product_id AND ps.location_id = pr.location_id
            WHERE ps.location_id = ? AND ps.status = 'pending'
        `, [locationId]);

        res.json(submissions);
    } catch (error) {
        console.error('Error fetching pending submissions:', error);
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired', 
                message: 'Please log in again' 
            });
        }
        res.status(500).json({ error: 'Failed to fetch pending submissions' });
    }
});

// Approve a price submission
router.put('/approve/:submissionId', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Access token is required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY || "defaultSecretKey");
        const submissionId = req.params.submissionId;

        // Get the submission details
        const [submission] = await db.query(
            'SELECT * FROM price_submissions WHERE submission_id = ?',
            [submissionId]
        );

        if (!submission.length) {
            return res.status(404).json({ error: 'Submission not found' });
        }

        // Check if user is an owner of this location
        const [owner] = await db.query(
            'SELECT * FROM owners WHERE user_id = ? AND location_id = ?',
            [decoded.userId, submission[0].location_id]
        );

        if (!owner.length) {
            return res.status(403).json({ error: 'Not authorized to approve this submission' });
        }

        // Start a transaction
        await db.query('START TRANSACTION');

        try {
            // Update the price
            await db.query(
                'UPDATE prices SET price = ? WHERE product_id = ? AND location_id = ?',
                [submission[0].new_price, submission[0].product_id, submission[0].location_id]
            );

            // Update submission status
            await db.query(
                'UPDATE price_submissions SET status = "approved", approved_at = CURRENT_TIMESTAMP WHERE submission_id = ?',
                [submissionId]
            );

            // Get the updated submission with all details
            const [updatedSubmission] = await db.query(`
                SELECT 
                    ps.*,
                    p.product_name,
                    c.username as customer_name,
                    pr.price as current_price
                FROM price_submissions ps
                JOIN products p ON ps.product_id = p.product_id
                JOIN customers c ON ps.customer_id = c.user_id
                JOIN prices pr ON ps.product_id = pr.product_id AND ps.location_id = pr.location_id
                WHERE ps.submission_id = ?
            `, [submissionId]);

            await db.query('COMMIT');

            // Emit event to the customer's room
            if (io) {
                io.to(`user_${submission[0].customer_id}`).emit('priceSubmissionApproved', {
                    submission: updatedSubmission[0],
                    message: `Your price submission for ${updatedSubmission[0].product_name} has been approved`
                });
            }

            res.json({ message: 'Price update approved successfully' });
        } catch (error) {
            await db.query('ROLLBACK');
            throw error;
        }
    } catch (error) {
        console.error('Error approving price submission:', error);
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired', 
                message: 'Please log in again' 
            });
        }
        res.status(500).json({ error: 'Failed to approve price submission' });
    }
});

// Reject a price submission
router.put('/reject/:submissionId', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Access token is required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY || "defaultSecretKey");
        const submissionId = req.params.submissionId;

        // Get the submission details
        const [submission] = await db.query(
            'SELECT * FROM price_submissions WHERE submission_id = ?',
            [submissionId]
        );

        if (!submission.length) {
            return res.status(404).json({ error: 'Submission not found' });
        }

        // Check if user is an owner of this location
        const [owner] = await db.query(
            'SELECT * FROM owners WHERE user_id = ? AND location_id = ?',
            [decoded.userId, submission[0].location_id]
        );

        if (!owner.length) {
            return res.status(403).json({ error: 'Not authorized to reject this submission' });
        }

        // Update submission status
        await db.query(
            'UPDATE price_submissions SET status = "rejected", rejected_at = CURRENT_TIMESTAMP WHERE submission_id = ?',
            [submissionId]
        );

        // Get the updated submission with all details
        const [updatedSubmission] = await db.query(`
            SELECT 
                ps.*,
                p.product_name,
                c.username as customer_name,
                pr.price as current_price
            FROM price_submissions ps
            JOIN products p ON ps.product_id = p.product_id
            JOIN customers c ON ps.customer_id = c.user_id
            JOIN prices pr ON ps.product_id = pr.product_id AND ps.location_id = pr.location_id
            WHERE ps.submission_id = ?
        `, [submissionId]);

        // Emit event to the customer's room
        if (io) {
            io.to(`user_${submission[0].customer_id}`).emit('priceSubmissionRejected', {
                submission: updatedSubmission[0],
                message: `Your price submission for ${updatedSubmission[0].product_name} has been rejected`
            });
        }

        res.json({ message: 'Price update rejected successfully' });
    } catch (error) {
        console.error('Error rejecting price submission:', error);
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired', 
                message: 'Please log in again' 
            });
        }
        res.status(500).json({ error: 'Failed to reject price submission' });
    }
});

module.exports = {
    router,
    initializeSocket
}; 