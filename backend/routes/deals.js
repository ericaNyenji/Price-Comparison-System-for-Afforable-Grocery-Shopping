const express = require('express');
const router = express.Router();
const db = require('../db');
const { createDealExpirationAlerts } = require('../scheduledTasks');

// Get all active deals
router.get('/', async (req, res) => {
  try {
    const query = `
      SELECT 
        p.product_id,
        p.product_name,
        p.image_path,
        pr.price,
        d.deal_percentage,
        d.deal_start_date,
        d.deal_end_date,
        sl.location_name,
        s.supermarket_name,
        d.location_id,
        ROUND(pr.price * (1 - d.deal_percentage/100), 2) as deal_price
      FROM deals d
      JOIN products p ON d.product_id = p.product_id
      JOIN prices pr ON d.product_id = pr.product_id AND d.location_id = pr.location_id
      JOIN supermarket_locations sl ON d.location_id = sl.location_id
      JOIN supermarkets s ON sl.supermarket_id = s.supermarket_id
      WHERE CURRENT_TIMESTAMP BETWEEN d.deal_start_date AND d.deal_end_date
    `;
    const [rows] = await db.query(query);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Error fetching deals:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch deals' });
  }
});

// Add a product to deals
router.post('/', async (req, res) => {
  try {
    const { productId, dealStartDate, dealEndDate, locationId, PercentageDiscount } = req.body;

    // Validate required fields
    if (!productId || !dealStartDate || !dealEndDate || !locationId || !PercentageDiscount) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    // Check if deal already exists
    const [existingDeals] = await db.query(
      'SELECT * FROM deals WHERE product_id = ? AND location_id = ?',
      [productId, locationId]
    );

    if (existingDeals.length > 0) {
      return res.status(400).json({ success: false, error: 'A deal already exists for this product at this location' });
    }

    // Add new deal
    const [result] = await db.query(
      `INSERT INTO deals (product_id, location_id, deal_percentage, deal_start_date, deal_end_date)
       VALUES (?, ?, ?, ?, ?)`,
      [productId, locationId, PercentageDiscount, dealStartDate, dealEndDate]
    );

    // Update prices table to mark as on deal
    await db.query(
      `UPDATE prices 
       SET on_deal = true 
       WHERE product_id = ? AND location_id = ?`,
      [productId, locationId]
    );

    // Get complete deal info for socket emission
    const dealQuery = `
      SELECT 
        p.product_id,
        p.product_name,
        p.image_path,
        pr.price,
        d.deal_percentage,
        d.deal_start_date,
        d.deal_end_date,
        sl.location_name,
        s.supermarket_name,
        d.location_id,
        ROUND(pr.price * (1 - d.deal_percentage/100), 2) as deal_price
      FROM deals d
      JOIN products p ON d.product_id = p.product_id
      JOIN prices pr ON d.product_id = pr.product_id AND d.location_id = pr.location_id
      JOIN supermarket_locations sl ON d.location_id = sl.location_id
      JOIN supermarkets s ON sl.supermarket_id = s.supermarket_id
      WHERE d.product_id = ? AND d.location_id = ?
    `;
    const [dealRows] = await db.query(dealQuery, [productId, locationId]);
    
    if (dealRows.length > 0) {
      // Emit socket event for new deal to all connected clients
      req.app.get('io').emit('newDeal', dealRows[0]);

      try {
        // Check for expiring deals immediately
        await createDealExpirationAlerts(req.app.get('io'));
        console.log('Successfully checked for expiring deals');
      } catch (error) {
        console.error('Error checking for expiring deals:', error);
        // Don't fail the request if this check fails
      }

      // Check if deal will expire within 24 hours
      const endDate = new Date(dealEndDate);
      const now = new Date();
      const hoursUntilExpiration = Math.round((endDate - now) / (1000 * 60 * 60));

      if (hoursUntilExpiration <= 24) {
        // Get users who have this product in favorites
        const [favoriteUsers] = await db.query(
          'SELECT user_id FROM favorites WHERE product_id = ?',
          [productId]
        );

        // Create and emit alerts for each user who has the product in favorites
        for (const user of favoriteUsers) {
          const alertMessage = `Hurry! The deal on ${dealRows[0].product_name} at ${dealRows[0].supermarket_name}, ${dealRows[0].location_name} expires in ${hoursUntilExpiration} hours!`;
          
          // Insert alert into database
          const [result] = await db.query(
            'INSERT INTO alerts (user_id, user_type, message, created_at, type, product_id, location_id) VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?)',
            [user.user_id, 'customer', alertMessage, 'deal_expiration', productId, locationId]
          );

          // Send real-time alert
          req.app.get('io').to(`user_${user.user_id}`).emit('newAlert', {
            alert_id: result.insertId,
            message: alertMessage,
            timestamp: new Date().toISOString(),
            type: 'deal_expiration',
            product_id: productId,
            location_id: locationId
          });
        }
      }
    }

    res.json({ 
      success: true, 
      message: 'Product added to deals successfully',
      dealId: result.insertId
    });
  } catch (error) {
    console.error('Error adding product to deals:', error);
    res.status(500).json({ success: false, error: 'Failed to add product to deals' });
  }
});

// Remove a product from deals
router.delete('/:productId', async (req, res) => {
  const { productId } = req.params;
  const { locationId } = req.query;

  try {
    // Delete the deal
    await db.query(
      'DELETE FROM deals WHERE product_id = ? AND location_id = ?',
      [productId, locationId]
    );

    // Update price entry to remove on_deal flag
    await db.query(
      'UPDATE prices SET on_deal = false WHERE product_id = ? AND location_id = ?',
      [productId, locationId]
    );

    // Emit socket event for removed deal to all connected clients
    req.app.get('io').emit('dealRemoved', { 
      productId: parseInt(productId), 
      locationId: parseInt(locationId) 
    });

    res.json({ success: true, message: 'Product removed from deals successfully' });
  } catch (error) {
    console.error('Error removing deal:', error);
    res.status(500).json({ success: false, error: 'Failed to remove deal' });
  }
});

// Update a deal
router.put('/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    const { dealStartDate, dealEndDate, locationId, PercentageDiscount } = req.body;
    
    // Validate required fields
    if (!dealEndDate || !locationId || !PercentageDiscount) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    // Validate dates
    const endDate = new Date(dealEndDate);
    const currentDate = new Date();
    
    if (endDate <= currentDate) {
      return res.status(400).json({ success: false, message: 'End date must be in the future' });
    }

    const query = `
      UPDATE deals 
      SET deal_end_date = ?,
          deal_percentage = ?
      WHERE product_id = ? AND location_id = ?
    `;

    await db.query(query, [
      dealEndDate,
      PercentageDiscount,
      productId,
      locationId
    ]);

    // Get updated deal info for socket emission
    const dealQuery = `
      SELECT 
        p.product_id,
        p.product_name,
        p.image_path,
        pr.price,
        d.deal_percentage,
        d.deal_start_date,
        d.deal_end_date,
        sl.location_name,
        s.supermarket_name,
        d.location_id,
        ROUND(pr.price * (1 - d.deal_percentage/100), 2) as deal_price
      FROM deals d
      JOIN products p ON d.product_id = p.product_id
      JOIN prices pr ON d.product_id = pr.product_id AND d.location_id = pr.location_id
      JOIN supermarket_locations sl ON d.location_id = sl.location_id
      JOIN supermarkets s ON sl.supermarket_id = s.supermarket_id
      WHERE d.product_id = ? AND d.location_id = ?
    `;
    const [dealRows] = await db.query(dealQuery, [productId, locationId]);
    
    if (dealRows.length > 0) {
      // Emit socket event for updated deal to all connected clients
      req.app.get('io').emit('dealUpdated', dealRows[0]);
    }

    res.json({ success: true, message: 'Deal updated successfully' });
  } catch (error) {
    console.error('Error updating deal:', error);
    res.status(500).json({ success: false, message: 'Error updating deal' });
  }
});

module.exports = router;