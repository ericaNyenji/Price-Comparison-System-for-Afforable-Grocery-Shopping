import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";  
import './CustomerDashboard.css';
import './SupermarketOwnerDashboard.css';
import io from 'socket.io-client';

const SupermarketOwnerDashboard = () => {
  const navigate = useNavigate(); 
  const name = sessionStorage.getItem("name");
  const locationId = sessionStorage.getItem("locationId");
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productImage, setProductImage] = useState(null);
  const [productCategory, setProductCategory] = useState("1");
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [productsInStock, setProductsInStock] = useState({});
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [newSubmissions, setNewSubmissions] = useState([]);
  const [existingProducts, setExistingProducts] = useState([]);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await axios.get('http://localhost:5000/api/category');
        setCategories(response.data.data);
        setLoading(false);
      } catch (err) {
        setError('Failed to fetch categories');
        setLoading(false);
      }
    };

    fetchCategories();
  }, []);
  
  // Initialize socket connection
  useEffect(() => {
    const newSocket = io('http://localhost:5000', {
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });
    
    newSocket.on('connect', () => {
      newSocket.emit('joinOwnerRoom', locationId);
    });

    newSocket.on('newPriceSubmission', (data) => {
      setNewSubmissions(prev => [...prev, data]);
      alert(data.message);
    });

    return () => {
      newSocket.off('connect');
      newSocket.off('newPriceSubmission');
      newSocket.close();
    };
  }, [locationId]);

  // Fetch all products for dropdown
  useEffect(() => {
    const fetchAllProducts = async () => {
      try {
        const response = await axios.get('http://localhost:5000/api/products');
        setExistingProducts(response.data);
      } catch (error) {
        console.error('Error fetching products:', error);
      }
    };
    fetchAllProducts();
  }, []);

  // Helper to group products by category
  const groupProductsByCategory = (products) => {
    return products.reduce((acc, product) => {
      const categoryId = product.category_id?.toString() || 'unknown';
      if (!acc[categoryId]) {
        acc[categoryId] = {
          category_name: product.category_name || 'Unknown',
          products: []
        };
      }
      acc[categoryId].products.push(product);
      return acc;
    }, {});
  };

  // Fetch products in stock when component mounts or after add
  const fetchProductsInStock = async () => {
    try {
      setLoadingProducts(true);
      const locationId = sessionStorage.getItem("locationId") || 1;
      const response = await axios.get(`http://localhost:5000/api/instock?locationId=${locationId}`);
      const groupedProducts = groupProductsByCategory(response.data.data || []);
      setProductsInStock(groupedProducts);
    } catch (error) {
      console.error("Error fetching products:", error);
      setProductsInStock({});
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    fetchProductsInStock();
  }, []);

  const handleProductSelect = (e) => {
    const productId = e.target.value;
    const product = existingProducts.find(p => p.product_id === parseInt(productId));
    setSelectedProduct(product);
    setIsNewProduct(false);
    if (product) {
      setProductName(product.product_name);
      setProductCategory(product.category_id?.toString() || "1");
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      const token = sessionStorage.getItem("token");
      if (!token) {
        alert("Please log in again");
        return;
      }

      let productId;
      if (isNewProduct) {
        // Create new product
        const formData = new FormData();
        formData.append('productName', productName);
        formData.append('productPrice', productPrice);
        formData.append('productImage', productImage);
        formData.append('categoryId', productCategory);

        const productResponse = await axios.post(
          "http://localhost:5000/api/products",
          formData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'multipart/form-data',
            },
          }
        );
        productId = productResponse.data.product_id;
      } else {
        productId = selectedProduct.product_id;
      }

      // Add price for the product
      const priceResponse = await axios.post(
        "http://localhost:5000/api/prices",
        {
          product_id: productId,
          price: productPrice,
          location_id: locationId
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (priceResponse.data.status === 'success') {
        alert("Product added successfully!");
        // Reset form
        setProductName("");
        setProductPrice("");
        setProductImage(null);
        setProductCategory("1");
        setIsNewProduct(false);
        setSelectedProduct(null);
        // Refresh products list using the refactored fetch
        await fetchProductsInStock();
      }
    } catch (error) {
      console.error("Error adding product:", error);
      if (error.response && error.response.status === 400 && error.response.data?.error === 'Product already exists in the supermarket') {
        alert('Product already exists in the supermarket');
      } else {
        alert("Failed to add product. Please try again.");
      }
    }
  };

  const handleCategoryClick = (categoryId) => {
    // Get all products in the selected category with their prices
    const categoryProducts = Object.values(productsInStock)
      .flatMap(category => category.products)
      .filter(product => product.category_id === categoryId)
      .map(product => ({
        product_id: product.product_id,
        product_name: product.product_name,
        image_path: product.image_path,
        price: product.price
      }));
    
    navigate(`/owner-category/${categoryId}`, { state: { products: categoryProducts } });
  };

  const handleApproveSubmission = async (submissionId) => {
    try {
      const token = sessionStorage.getItem("token");
      const response = await axios.put(
        `http://localhost:5000/api/price-submissions/approve/${submissionId}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setNewSubmissions(prev => prev.filter(sub => sub.submission.submission_id !== submissionId));
      alert("Price submission approved successfully!");
    } catch (error) {
      console.error("Error approving submission:", error);
      alert("Failed to approve submission.");
    }
  };

  const handleRejectSubmission = async (submissionId) => {
    try {
      const token = sessionStorage.getItem("token");
      const response = await axios.put(
        `http://localhost:5000/api/price-submissions/reject/${submissionId}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setNewSubmissions(prev => prev.filter(sub => sub.submission.submission_id !== submissionId));
      alert("Price submission rejected successfully!");
    } catch (error) {
      console.error("Error rejecting submission:", error);
      alert("Failed to reject submission.");
    }
  };
  
  if (loading) return <div className="loading">Loading...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="owner-dashboard">
      <h1>Hello {name}, Welcome to Your Dashboard!</h1>
      <h2>Products in Stock</h2>
      <div className="categories-grid">
        {categories.map((category) => (
          <div
            key={category.category_id}
            className="category-card"
            onClick={() => handleCategoryClick(category.category_id)}
          >
            <img
              src={`/images/categories/${category.category_name.toLowerCase()}.jpg`}
              alt={category.category_name}
            />
            <p>{category.category_name}</p>
          </div>
        ))}
      </div>

      <div className="add-product-section">
        <h2>Add New Product to your Supermarket</h2>
        <form onSubmit={handleAddProduct} className="add-product-form">
          <select
            value={selectedProduct?.product_id || ""}
            onChange={handleProductSelect}
            required={!isNewProduct}
            className="category-select"
          >
            <option value="">Select a product</option>
            {existingProducts.map(product => (
              <option key={product.product_id} value={product.product_id}>
                {product.product_name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="new-product-btn"
            onClick={() => {
              setIsNewProduct(true);
              setSelectedProduct(null);
            }}
          >
            Add New Product
          </button>
          {isNewProduct ? (
            <>
              <input 
                type="text" 
                placeholder="Product Name" 
                value={productName} 
                onChange={(e) => setProductName(e.target.value)}
                required
              />
              <div className="image-upload-container">
                <label htmlFor="productImage" className="image-upload-label">
                  {productImage ? 'Change Product Image' : 'Upload Product Image'}
                </label>
                <input
                  id="productImage"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setProductImage(e.target.files[0])}
                  required
                  className="image-upload-input"
                />
                {productImage && (
                  <div className="image-preview">
                    <img 
                      src={URL.createObjectURL(productImage)} 
                      alt="Preview" 
                      className="preview-image"
                    />
                  </div>
                )}
              </div>
              <select
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
                required
                className="category-select"
              >
                <option value="">Select Category</option>
                {categories.map(category => (
                  <option key={category.category_id} value={category.category_id}>
                    {category.category_name}
                  </option>
                ))}
              </select>
              <input 
                type="number" 
                placeholder="Product Price" 
                value={productPrice} 
                onChange={(e) => setProductPrice(e.target.value)}
                required
              />
            </>
          ) : selectedProduct ? (
            <>
              <div className="selected-product-preview">
                <img 
                  src={`http://localhost:5000/${selectedProduct.image_path}`} 
                  alt={selectedProduct.product_name}
                  className="preview-image"
                />
              </div>
              <input 
                type="number" 
                placeholder="Product Price" 
                value={productPrice} 
                onChange={(e) => setProductPrice(e.target.value)}
                required
              />
            </>
          ) : null}
          <button type="submit" className="submit-btn">Add Product</button>
        </form>
      </div>
    </div>
  );
};

export default SupermarketOwnerDashboard;
