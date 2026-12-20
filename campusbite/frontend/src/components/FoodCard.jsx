import { getFoodRatingInfo } from "../services/foodService.js";

const DEFAULT_FOOD_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 240'%3E%3Crect width='400' height='240' fill='%23FFF2E3'/%3E%3Ccircle cx='200' cy='120' r='58' fill='%23FFFFFF' stroke='%230B2545' stroke-width='4'/%3E%3Ccircle cx='200' cy='120' r='38' fill='%23F28C28' opacity='0.88'/%3E%3C/svg%3E";

function getDietaryMeta(dietaryType) {
  if (dietaryType === "non-vegetarian") {
    return { label: "Non-Veg", badgeClass: "non-veg" };
  }
  if (dietaryType === "vegan") {
    return { label: "Vegan", badgeClass: "veg" };
  }
  if (dietaryType === "vegetarian") {
    return { label: "Veg", badgeClass: "veg" };
  }
  return null;
}

export default function FoodCard({ food, onViewDetails }) {
  const restaurantName =
    (typeof food.restaurant === "object" ? food.restaurant?.name : food.restaurant) ||
    food.restaurantName ||
    "Campus Kitchen";
  const dietaryMeta = getDietaryMeta(food.dietaryType);
  const ratingInfo = getFoodRatingInfo(food);
  const hasAvailability = typeof food.isAvailable === "boolean";
  const imageSrc = food.image || DEFAULT_FOOD_FALLBACK;
  const imageAlt = food.imageAlt || `${food.name} (${food.cuisine}) from ${restaurantName}`;

  function handleImageError(event) {
    event.currentTarget.onerror = null;
    event.currentTarget.src = DEFAULT_FOOD_FALLBACK;
  }

  return (
    <article className="cb-food-card">
      <div className="cb-food-media">
        <img
          src={imageSrc}
          alt={imageAlt}
          className="cb-food-img"
          loading="lazy"
          onError={handleImageError}
        />
        <span className="cb-food-price">₹{food.price}</span>
        {food.isDemoData && <span className="cb-demo-tag">Demo Preview</span>}
      </div>

      <div className="cb-food-body">
        <div className="cb-food-meta-row">
          <span className="cb-cuisine-chip">{food.cuisine}</span>
          {dietaryMeta && (
            <span className={`cb-diet-badge ${dietaryMeta.badgeClass}`}>
              <span className="cb-diet-dot" aria-hidden="true" />
              {dietaryMeta.label}
            </span>
          )}
        </div>

        <h3 className="cb-food-title">{food.name}</h3>
        <p className="cb-food-restaurant">{restaurantName}</p>

        <div className="cb-food-stats">
          {ratingInfo && (
            <span
              className="cb-rating-pill"
              title={ratingInfo.isRestaurantRating ? "Restaurant rating" : undefined}
              aria-label={
                ratingInfo.isRestaurantRating
                  ? `Restaurant rated ${ratingInfo.value} out of 5`
                  : `Rated ${ratingInfo.value} out of 5`
              }
            >
              ★ {ratingInfo.value}
              {ratingInfo.isRestaurantRating ? " Restaurant" : ""}
            </span>
          )}
          {hasAvailability && (
            <span className={`cb-avail-text ${food.isAvailable ? "available" : "unavailable"}`}>
              {food.isAvailable ? "Available now" : "Currently unavailable"}
            </span>
          )}
        </div>

        <button
          type="button"
          className="cb-btn cb-btn-secondary cb-btn-sm cb-btn-block"
          onClick={() => onViewDetails?.(food)}
        >
          View Details
        </button>
      </div>
    </article>
  );
}
