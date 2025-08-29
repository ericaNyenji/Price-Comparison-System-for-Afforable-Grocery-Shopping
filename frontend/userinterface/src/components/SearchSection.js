// src/components/SearchSection.jsx
import React from 'react';
import SupermarketLocationPicker from './SupermarketLocationPicker';
import './SearchSection.css'; 


const SearchSection = ({
  searchQuery,
  handleSearchChange,
  showMap,
  setShowMap,
  handleSetLocation,
  handleUseCurrentLocation,
  customerLocation,
  searchRadius,
  setSearchRadius,
  filterType,
  handleFilterTypeChange,
  selectedFilter,
  handleFilterChange,
  supermarkets,
  loading,
  handleLocationSelect,
  handleSearchNoFilter
}) => {
  return (
    <section className="search-section">
      <div className="search-bar">
        <input
          type="text"
          placeholder="Search products..."
          value={searchQuery}
          onChange={handleSearchChange}
        />
      </div>

      <div className="location-controls">
        <button onClick={() => setShowMap(!showMap)}>
          {showMap ? 'Hide Map' : 'Show Map'}
        </button>
        <button onClick={handleSetLocation}>
          Set Another Location
        </button>
        <button onClick={handleUseCurrentLocation}>
          Use Current Location
        </button>
        <button onClick={handleSearchNoFilter}>Reset Filters: Get Cheapest Overall</button>
         <div>
            <label>Search Radius (km):</label>
            <input
              type="number"
              value={searchRadius}
              onChange={(e) => setSearchRadius(e.target.value)}
              min="1"
              max="50"
            />
          </div>
      </div>

      {showMap && (
        <SupermarketLocationPicker
          onLocationSelect={handleLocationSelect}
          showAllSupermarkets={true}
        />
      )}

      <div className="filter-controls">
        <select value={filterType} onChange={handleFilterTypeChange}>
          <option value="supermarket">Filter by Supermarket</option>
          <option value="none">No Filter</option>
        </select>

        {filterType === "supermarket" && (
          <select value={selectedFilter} onChange={handleFilterChange}>
            <option value="">Select Supermarket</option>
            {supermarkets.map((supermarket) => (
              <option key={supermarket.supermarket_id} value={supermarket.supermarket_name}>
                {supermarket.supermarket_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading && <div className="loading">Loading...</div>}
    </section>
  );
};

export default SearchSection;
