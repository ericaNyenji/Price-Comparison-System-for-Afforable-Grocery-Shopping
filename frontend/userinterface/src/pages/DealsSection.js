import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import io from 'socket.io-client';
import './DealsSection.css';

const DealsSection = () => {
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // Initialize socket connection
  useEffect(() => {
    const userId = sessionStorage.getItem("userId");
    const newSocket = io('http://localhost:5000', {
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      auth: {
        userId: userId
      }
    });
    
    // Set up socket event listeners immediately
    newSocket.on('connect', () => {
      // Authenticate the socket connection with user data
      newSocket.emit('authenticate', {
        userId: userId
      });
    });

    newSocket.on('connect_error', (error) => {
      console.error("Socket connection error:", error.message);
    });

    newSocket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') {
        // the disconnection was initiated by the server, reconnect manually
        newSocket.connect();
      }
    });
    
    newSocket.on('newDeal', (deal) => {
      setDeals(prevDeals => [...prevDeals, deal]);
    });

    newSocket.on('dealUpdated', (updatedDeal) => {
      setDeals(prevDeals => 
        prevDeals.map(deal => 
          deal.product_id === updatedDeal.product_id && deal.location_id === updatedDeal.location_id
            ? updatedDeal
            : deal
        )
      );
    });

    newSocket.on('dealRemoved', (data) => {
      setDeals(prevDeals => 
        prevDeals.filter(deal => 
          !(deal.product_id === data.productId && deal.location_id === data.locationId)
        )
      );
    });

    newSocket.on('priceUpdated', (updatedPrice) => {
      setDeals(prevDeals => 
        prevDeals.map(deal => {
          if (deal.product_id === updatedPrice.product_id && deal.location_id === updatedPrice.location_id) {
            // If the price is updated and there's no deal, remove it from the deals list
            if (!updatedPrice.on_deal) {
              return null;
            }
            // Update the price and recalculate the deal price
            return {
              ...deal,
              price: updatedPrice.price,
              deal_price: Math.round(updatedPrice.price * (1 - deal.deal_percentage/100))
            };
          }
          return deal;
        }).filter(Boolean) // Remove any null entries (deals that were removed)
      );
    });

    return () => {
      newSocket.off('connect');
      newSocket.off('connect_error');
      newSocket.off('disconnect');
      newSocket.off('newDeal');
      newSocket.off('dealUpdated');
      newSocket.off('dealRemoved');
      newSocket.off('priceUpdated');
      newSocket.close();
    };
  }, []);

  // Fetch deals
  useEffect(() => {
    const fetchDeals = async () => {
      try {
        setLoading(true);
        const response = await axios.get('http://localhost:5000/api/deals');
        setDeals(response.data.data);
      } catch (error) {
        console.error('Error fetching deals:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDeals();
  }, []);

  const handleDealClick = (productId) => {
    navigate(`/products-details/${productId}`);
  };

  if (loading) {
    return <div className="loading">Loading deals...</div>;
  }

  return (
    <section className="deals-section">
      <h2>Special Deals</h2>
      {deals.length > 0 ? (
        <div className="grid">
          {deals.map((deal) => (
            <div
              className="card deal-card"
              key={`${deal.product_id}-${deal.location_name}`}
              onClick={() => handleDealClick(deal.product_id)}
            >
              <div 
                className="card-media"
                style={{ backgroundImage: `url(http://localhost:5000/${deal.image_path})` }}
              />
              <div className="card-content">
                <h3>{deal.product_name}</h3>
                <div className="deal-price-info">
                  <p className="original-price">Original: HUF {deal.price} </p>
                  <p className="deal-price">Now: HUF {deal.deal_price} </p>
                  <p className="discount">Save: {deal.deal_percentage}%</p>
                </div>
                <div className="deal-location-info">
                  <p className="store">🏬 {deal.supermarket_name}</p>
                  <p className="location">📍 {deal.location_name}</p>
                </div>
                <div className="deal-dates">
                  <p className="deal-start">Started: {deal.deal_start_date ? new Date(deal.deal_start_date).toLocaleDateString() : 'Loading...'}</p>
                  <p className="deal-end">Ends: {deal.deal_end_date ? new Date(deal.deal_end_date).toLocaleDateString() : 'Loading...'}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="no-items">No deals available at the moment</p>
      )}
    </section>
  );
};

export default DealsSection;
