const express = require('express');
const router = express.Router();
const db = require('../db');
const jwt = require('jsonwebtoken');

let io;

// Initialize socket.io
const initializeSocket = (socketIO) => {
    io = socketIO;
};

// Get reviews for a product at a specific location
router.get('/product/:productId/location/:locationId', async (req, res) => {
    try {
        const [reviews] = await db.query(`
            SELECT r.*, c.username as customer_name, sl.location_name
            FROM reviews r
            JOIN customers c ON r.customer_id = c.user_id
            JOIN supermarket_locations sl ON r.location_id = sl.location_id
            WHERE r.product_id = ? AND r.location_id = ?
            ORDER BY r.created_at DESC
        `, [req.params.productId, req.params.locationId]);
        res.json(reviews);
    } catch (error) {
        console.error('Error fetching reviews:', error);
        res.status(500).json({ error: 'Failed to fetch reviews' });
    }
});


router.post('/', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Access token is required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY || "defaultSecretKey");
        const { product_id, location_id, rating, comment } = req.body;

        const [result] = await db.query(
            'INSERT INTO reviews (customer_id, product_id, location_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
            [decoded.userId, product_id, location_id, rating, comment]
        );

        // Fetch the newly created review with customer name and location
        const [newReview] = await db.query(`
            SELECT r.*, c.username as customer_name, sl.location_name
            FROM reviews r
            JOIN customers c ON r.customer_id = c.user_id
            JOIN supermarket_locations sl ON r.location_id = sl.location_id
            WHERE r.review_id = ?
        `, [result.insertId]);

        // Emit the new review to all connected clients
        if (io) {
            io.emit('newReview', newReview[0]);
        }

        res.status(201).json(newReview[0]);
    } catch (error) {
        console.error('Error creating review:', error);
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired', 
                message: 'Please log in again' 
            });
        }
        res.status(500).json({ error: 'Failed to create review' });
    }
});


router.delete('/:reviewId', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Access token is required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY || "defaultSecretKey");
        const reviewId = req.params.reviewId;

        // Check if the review belongs to the current user
        const [review] = await db.query(
            'SELECT * FROM reviews WHERE review_id = ? AND customer_id = ?',
            [reviewId, decoded.userId]
        );

        if (!review.length) {
            return res.status(403).json({ error: 'Not authorized to delete this review' });
        }

        await db.query('DELETE FROM reviews WHERE review_id = ?', [reviewId]);

        // Emit the deleted review ID to all connected clients
        if (io) {
            io.emit('reviewDeleted', reviewId);
        }

        res.json({ message: 'Review deleted successfully' });
    } catch (error) {
        console.error('Error deleting review:', error);
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                error: 'Token expired', 
                message: 'Please log in again' 
            });
        }
        res.status(500).json({ error: 'Failed to delete review' });
    }
});

module.exports = {
    router,
    initializeSocket
};

