import React, { useState } from "react";
import axios from "axios";
import { useNavigate, Link } from "react-router-dom";
import SupermarketLocationPicker from '../components/SupermarketLocationPicker';
import './Register.css';

const Register = () => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [supermarketLocation, setSupermarketLocation] = useState(null);
  const [supermarketType, setSupermarketType] = useState("");
  const [supermarketName, setSupermarketName] = useState("");
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (formData.role === "owner") {
        if (!supermarketLocation || !supermarketType || !supermarketName) {
          setError("Please fill in all supermarket details");
          return;
        }
      }

      await axios.post("http://localhost:5000/api/register", {
        ...formData,
        supermarketLocation,
        supermarketType,
        supermarketName,
      });
      setSuccess(true);
      setError("");
      setTimeout(() => {
        navigate("/login");
      }, 2000);
    } catch (err) {
      setError(err.response?.data?.error || "Registration failed");
    }
  };

  return (
    <div className="register-container">
      <h2 className="register-title">Register</h2>
      {error && <p className="error-message">{error}</p>}
      {success && (
        <div className="success-message">
          <p>Registration successful! Redirecting to login...</p>
        </div>
      )}
      <form className="register-form" onSubmit={handleSubmit}>
        <input
          className="input-field"
          type="text"
          name="name"
          placeholder="Full Name"
          value={formData.name}
          onChange={handleChange}
          required
        />
        <input
          className="input-field"
          type="email"
          name="email"
          placeholder="Email"
          value={formData.email}
          onChange={handleChange}
          required
        />
        <input
          className="input-field"
          type="password"
          name="password"
          placeholder="Password"
          value={formData.password}
          onChange={handleChange}
          required
        />
        <select
          className="input-field"
          name="role"
          value={formData.role}
          onChange={handleChange}
          required
        >
          <option value="">Select Role</option>
          <option value="customer">Customer</option>
          <option value="owner">Supermarket Owner</option>
        </select>

        {formData.role === "owner" && (
          <SupermarketLocationPicker
            onLocationSelect={setSupermarketLocation}
            onSupermarketSelect={setSupermarketType}
            onNameChange={setSupermarketName}
          />
        )}

        <button className="btn submit-btn" type="submit">
          Register
        </button>
      </form>
      <div >
        <p>Already have an account? <Link className="login-link" to="/login">Login here</Link></p>
      </div>
    </div>
  );
};

export default Register;