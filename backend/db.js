const mysql = require('mysql2/promise');
require('dotenv').config();

const connection = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// Test the connection
const testConnection = async () => {
  try {
    const conn = await connection.getConnection();
    console.log('✅ Database connection successful');
    conn.release();
  } catch (err) {
    console.error('❌ Database connection failed:', err);
  }
};

testConnection();

module.exports = connection;





