import React from "react";
import { useNavigate } from "react-router-dom";

const ResultsSection = ({ items, loading, searchQuery }) => {
  const navigate = useNavigate();

  return (
    <section className="results-section">
      {items.length > 0 ? (
        <div className="grid">
          {items.map((item, idx) => (
            <div
              className="card"
              key={idx}
              onClick={() => navigate(`/products-details/${item.product_id}`)}
            >
              <div
                className="card-media"
                style={{ backgroundImage: `url(http://localhost:5000/${item.image_path})` }}
              />
              <div className="card-content">
                <h3>{item.product_name}</h3>
                <div className="price-info">
                  <p className="supermarket">🏬 {item.supermarket_name}</p>
                  <p className="location">📍 {item.location_name}</p>
                  <p className="price">HUF {item.price}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        !loading && searchQuery && <p className="no-items">No items found</p>
      )}
    </section>
  );
};

export default ResultsSection;
