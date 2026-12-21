import { useEffect } from "react";
import { Link } from "react-router-dom";
import { getFoodRatingInfo, parseValidRating } from "../services/foodService.js";

const MODAL_IMAGE_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 220'%3E%3Crect width='400' height='220' fill='%23FFF2E3'/%3E%3Ccircle cx='200' cy='110' r='54' fill='%23FFFFFF' stroke='%230B2545' stroke-width='4'/%3E%3Ccircle cx='200' cy='110' r='36' fill='%23F28C28' opacity='0.88'/%3E%3C/svg%3E";

export default function DetailModal({ item, type, relatedFoods = [], onClose }) {
  useEffect(() => {
    if (!item) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const isFood = type === "food";
  const foodRatingInfo = isFood ? getFoodRatingInfo(item) : null;
  const restaurantRating = !isFood ? parseValidRating(item.rating) : null;
  const restaurantDeliveryTime = !isFood ? item.deliveryTime || item.slaString || null : null;
  const restaurantName =
    (typeof item.restaurant === "object" ? item.restaurant?.name : item.restaurant) ||
    item.restaurantName ||
    item.name;

  return (
    <div
      className="cb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cb-detail-title"
      onClick={onClose}
    >
      <div className="cb-modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="cb-modal-head">
          <div>
            <span className="cb-placeholder-badge" style={{ marginBottom: "6px" }}>
              {item.isDemoData ? "Demonstration Preview" : isFood ? "Food Details" : "Restaurant Details"}
            </span>
            <h2 id="cb-detail-title">{item.name}</h2>
          </div>
          <button
            type="button"
            className="cb-modal-close"
            onClick={onClose}
            aria-label="Close details"
          >
            ✕
          </button>
        </div>

        {item.image && (
          <div className="cb-modal-media">
            <img
              src={item.image}
              alt={item.imageAlt || item.name}
              className="cb-food-img"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = MODAL_IMAGE_FALLBACK;
              }}
            />
          </div>
        )}

        <div className="cb-modal-body">
          {isFood ? (
            <>
              <div className="cb-modal-facts">
                <div className="cb-fact-box">
                  <span>Price</span>
                  <strong>₹{item.price}</strong>
                </div>
                <div className="cb-fact-box">
                  <span>Cuisine</span>
                  <strong>{item.cuisine}</strong>
                </div>
                <div className="cb-fact-box">
                  <span>Restaurant</span>
                  <strong>{restaurantName}</strong>
                </div>
                {foodRatingInfo && (
                  <div className="cb-fact-box">
                    <span>{foodRatingInfo.isRestaurantRating ? "Restaurant Rating" : "Rating"}</span>
                    <strong>★ {foodRatingInfo.value}</strong>
                  </div>
                )}
                {(item.prepTimeMinutes ?? item.preparationTimeMins) > 0 && (
                  <div className="cb-fact-box">
                    <span>Prep Estimate</span>
                    <strong>
                      ~{item.prepTimeMinutes ?? item.preparationTimeMins} mins
                      {item.isDemoData ? " (demo)" : ""}
                    </strong>
                  </div>
                )}
              </div>
              {item.description && <p className="cb-modal-desc">{item.description}</p>}
              {typeof item.isAvailable === "boolean" && (
                <p className={`cb-avail-text ${item.isAvailable ? "available" : "unavailable"}`}>
                  {item.isAvailable ? "Available on campus menu" : "Currently out of stock"}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="cb-modal-facts">
                <div className="cb-fact-box">
                  <span>Cuisines</span>
                  <strong>
                    {Array.isArray(item.cuisines) ? item.cuisines.join(", ") : item.cuisine}
                  </strong>
                </div>
                {item.priceInfo && (
                  <div className="cb-fact-box">
                    <span>Price Range</span>
                    <strong>{item.priceInfo}</strong>
                  </div>
                )}
                {restaurantDeliveryTime && (
                  <div className="cb-fact-box">
                    <span>Delivery Time</span>
                    <strong>{restaurantDeliveryTime}</strong>
                  </div>
                )}
                {item.campus && (
                  <div className="cb-fact-box">
                    <span>Campus Area</span>
                    <strong>{item.campus}</strong>
                  </div>
                )}
                {restaurantRating !== null && (
                  <div className="cb-fact-box">
                    <span>Restaurant Rating</span>
                    <strong>★ {restaurantRating}</strong>
                  </div>
                )}
              </div>
              {item.address && <p className="cb-modal-desc">Location: {item.address}</p>}

              {relatedFoods.length > 0 && (
                <div className="cb-modal-related">
                  <h3>Available Menu Highlights</h3>
                  <ul>
                    {relatedFoods.map((dish) => (
                      <li key={dish._id}>
                        <span>{dish.name} ({dish.cuisine})</span>
                        <strong>₹{dish.price}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          <div className="cb-modal-actions">
            {item.swiggyUrl && (
              <a
                href={item.swiggyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="cb-btn cb-btn-primary cb-btn-sm"
              >
                Open in Swiggy ↗
              </a>
            )}
            <Link to="/discover" className="cb-btn cb-btn-primary cb-btn-sm" onClick={onClose}>
              Explore More Food
            </Link>
            <Link to="/campus-cravings" className="cb-btn cb-btn-secondary cb-btn-sm" onClick={onClose}>
              Not what you crave? Request on CampusCravings
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
