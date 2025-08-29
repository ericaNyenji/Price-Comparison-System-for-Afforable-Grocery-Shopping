const express = require('express');
const router = express.Router();
const db = require('../db'); 

// Your route: /api/productsbycategory/:categoryId
router.get('/:categoryId', async (req, res) => {
  const { categoryId } = req.params;

  try {
    const [category] = await db.query(
      "SELECT * FROM categories WHERE category_id = ?",
      [categoryId]
    );

    if (!category.length) {
      return res.status(404).json({ message: "Category not found" });
    }

    const [products] = await db.query(
      "SELECT product_id, product_name, image_path FROM products WHERE category_id = ?",
      [categoryId]
    );

    res.json({
      category_name: category[0].category_name,
      products
    });
  } catch (err) {
    console.error("Error fetching products by category:", err);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
