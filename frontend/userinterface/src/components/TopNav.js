import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import './TopNav.css';

const TopNav = ({ userType }) => {
  const navigate = useNavigate();
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  //close profile menu when clicking outside
  const handleClickOutside = (event) => {
    if (!event.target.closest(".avatar-wrapper")) {
      setShowProfileMenu(false); 
    }
  };

  // Add event listener when component mounts and cleanup on unmount
  useEffect(() => {
    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, []);

  const goToHome = () => {
    if (userType === "customer") {
      navigate("/customer-dashboard");
    } else if (userType === "owner") {
      navigate("/owner-dashboard");
    } else {
      navigate("/");  // fallback to homepage if no valid role
    }
  };
  const goToFavorites = () => navigate("/favorites");
  const goToAlerts = () => navigate("/alerts");
  const goToProfile = () => navigate("/profile");
  const confirmLogout = () => { sessionStorage.clear(); navigate("/"); };

  return (
    <div className="top-nav">
     
      <img
        src="/images/home.png"
        alt="home"
        className="top-nav-icon"
        title="Home"
        onClick={goToHome}
      />

      {userType === "customer" && (
        <>
          <img
            src="/images/favorites.png"
            alt="Favorites"
            className="top-nav-icon"
            title="Favorites"
            onClick={goToFavorites}
          />
          <img
            src="/images/alerts.png"
            alt="Alerts"
            className="top-nav-icon"
            title="Cart"
            onClick={goToAlerts}
          />
        </>
      )}

<div
        className="avatar-wrapper"
        onClick={(e) => {
          e.stopPropagation(); // Prevent the event from propagating to the document click listener
          setShowProfileMenu((prev) => !prev); // Toggle profile menu visibility
        }}
      >
        <img
          src="/images/profile.png"
          alt="Profile"
          className="avatar-icon"
        />
        {showProfileMenu && (
          <div className="profile-menu">
            <div
              className="profile-menu-item"
              onClick={() => {
                goToProfile();
                setShowProfileMenu(false); // Close the menu after navigating
              }}
            >
              My Profile
            </div>
            <div
              className="profile-menu-item"
              onClick={confirmLogout}
            >
              Logout
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TopNav;