const express = require("express");
const bcrypt = require("bcryptjs");
//const jwt = require("jsonwebtoken");
const router = express.Router();
const db = require("../db"); 

// Register endpoint
router.post("/", async (req, res) => {//register will be the final path....NO I EDITED.-->>my backend will match exactly:POST /api/register
  const { name, email, password, role, supermarketLocation, supermarketType, supermarketName } = req.body;

  try {
    // Check if user already exists in either table
    const [existingCustomer] = await db.query("SELECT * FROM customers WHERE email = ?", [email]);
    const [existingOwner] = await db.query("SELECT * FROM owners WHERE email = ?", [email]);
    if (existingCustomer.length > 0 || existingOwner.length > 0) {
      return res.status(400).json({ error: "User already exists" });
    }

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert into correct table based on role
    const table = role === "owner" ? "owners" : "customers";
    
    // Prepare the query based on role
    let query, params;
    if (role === "owner") {
      // First, create the supermarket location
      const [locationResult] = await db.query(
        "INSERT INTO supermarket_locations (location_name, supermarket_id, latitude, longitude) VALUES (?, ?, ?, ?)",
        [supermarketName, supermarketType, supermarketLocation.lat, supermarketLocation.lng]
      );

      // Then create the owner with the location_id
      query = `INSERT INTO ${table} (username, email, password_hash, location_id) VALUES (?, ?, ?, ?)`;
      params = [name, email, hashedPassword, locationResult.insertId];
    } else {
      query = `INSERT INTO ${table} (username, email, password_hash) VALUES (?, ?, ?)`;
      params = [name, email, hashedPassword];
    }

    await db.query(query, params);

    res.status(201).json({ message: `${role} registered successfully` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
