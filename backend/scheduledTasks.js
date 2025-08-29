const db = require('./db');

// Function to remove expired deals
async function removeExpiredDeals() {
  try {
    // Update prices table to mark expired deals as not on deal
    await db.query(`
      UPDATE deals d
      JOIN prices p ON d.product_id = p.product_id AND d.location_id = p.location_id
      SET p.on_deal = false
      WHERE CURRENT_TIMESTAMP > d.deal_end_date
    `);

    // Remove expired deals
    await db.query(`
      DELETE FROM deals
      WHERE CURRENT_TIMESTAMP > deal_end_date
    `);

    console.log(' Expired deals removed successfully');
  } catch (error) {
    console.error('Error removing expired deals:', error);
  }
}

// Function to activate deals
async function activateDeals() {
  try {
    // Update prices table to mark active deals
    await db.query(`
      UPDATE deals d
      JOIN prices p ON d.product_id = p.product_id AND d.location_id = p.location_id
      SET p.on_deal = true
      WHERE CURRENT_TIMESTAMP BETWEEN d.deal_start_date AND d.deal_end_date
    `);

    console.log(' Active deals updated successfully');
  } catch (error) {
    console.error('Error activating deals:', error);
  }
}

// Function to create deal expiration alerts
async function createDealExpirationAlerts(io) {
  try {
    const query = `
      SELECT 
        d.deal_id,
        d.product_id,
        d.location_id,
        d.deal_end_date,
        p.product_name,
        sl.location_name,
        s.supermarket_name,
        d.deal_percentage,
        f.user_id,
        a.alert_id
      FROM deals d
      JOIN products p ON d.product_id = p.product_id
      JOIN supermarket_locations sl ON d.location_id = sl.location_id
      JOIN supermarkets s ON sl.supermarket_id = s.supermarket_id
      JOIN favorites f ON d.product_id = f.product_id
      LEFT JOIN alerts a ON d.product_id = a.product_id 
        AND d.location_id = a.location_id 
        AND a.type = 'deal_expiration'
        AND a.created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
      WHERE d.deal_end_date BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 24 HOUR)
        AND a.alert_id IS NULL
        AND TIMESTAMPDIFF(HOUR, NOW(), d.deal_end_date) < 24
    `;

    const [expiringDeals] = await db.query(query);

    console.log('Found expiring deals:', expiringDeals.length);

    // Create alerts for each expiring deal
    for (const deal of expiringDeals) {
      const expirationTime = new Date(deal.deal_end_date);
      const hoursUntilExpiration = Math.round((expirationTime - new Date()) / (1000 * 60 * 60));
      const alertMessage = `Hurry! The deal on ${deal.product_name} at ${deal.supermarket_name}, ${deal.location_name} expires in ${hoursUntilExpiration} hours!`;
      
      // Insert alert into database first
      const [result] = await db.query(
        'INSERT INTO alerts (user_id, message, created_at, type, product_id, location_id) VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?, ?)',
        [deal.user_id, alertMessage, 'deal_expiration', deal.product_id, deal.location_id]
      );
      
      // Only emit alert if io is available
      if (io) {
        try {
          io.to(`user_${deal.user_id}`).emit('newAlert', {
            alert_id: result.insertId,
            message: alertMessage,
            timestamp: new Date().toISOString(),
            type: 'deal_expiration',
            product_id: deal.product_id,
            location_id: deal.location_id
          });
          console.log(`Expiration alert sent to user ${deal.user_id}`);
        } catch (socketError) {
          console.error('Error sending socket alert:', socketError);
        }
      }
    }

    console.log(' Deal expiration alerts sent successfully');
  } catch (error) {
    console.error('Error creating deal expiration alerts:', error);
  }
}

module.exports = {
  removeExpiredDeals,
  activateDeals,
  createDealExpirationAlerts
}; 