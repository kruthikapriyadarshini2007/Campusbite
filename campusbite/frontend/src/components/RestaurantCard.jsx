const DEFAULT_RESTAURANT_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 220'%3E%3Crect width='400' height='220' fill='%23E9F0FA'/%3E%3Crect x='110' y='62' width='180' height='96' rx='14' fill='%230B2545'/%3E%3Cpath d='M130 96h140M130 122h90' stroke='%23F28C28' stroke-width='8' stroke-linecap='round'/%3E%3C/svg%3E";

export default function RestaurantCard({ restaurant, onViewRestaurant }) {
  const cuisinesText = Array.isArray(restaurant.cuisines)
    ? restaurant.cuisines.join(" · ")
    : restaurant.cuisine || "Multi-Cuisine";

  const priceInfo =
    restaurant.priceInfo ||
    (restaurant.avgPrice ? `Avg ₹${restaurant.avgPrice} per meal` : null);
  const deliveryTime = restaurant.deliveryTime || restaurant.slaString || null;

  const imageSrc = restaurant.image || DEFAULT_RESTAURANT_FALLBACK;
  const imageAlt = restaurant.imageAlt || `${restaurant.name} serving ${cuisinesText}`;

  function handleImageError(event) {
    event.currentTarget.onerror = null;
    event.currentTarget.src = DEFAULT_RESTAURANT_FALLBACK;
  }

  return (
    <article className="cb-restaurant-card">
      <div className="cb-restaurant-media">
        <img
          src={imageSrc}
          alt={imageAlt}
          className="cb-food-img"
          loading="lazy"
          onError={handleImageError}
        />
        {restaurant.isDemoData && <span className="cb-demo-tag">Demo Preview</span>}
      </div>

      <div className="cb-restaurant-body">
        <div className="cb-restaurant-top">
          <h3 className="cb-food-title">{restaurant.name}</h3>
          {restaurant.rating !== undefined && restaurant.rating !== null && (
            <span className="cb-rating-pill">★ {restaurant.rating}</span>
          )}
        </div>

        <p className="cb-restaurant-cuisines">{cuisinesText}</p>

        <div className="cb-restaurant-meta">
          {priceInfo && <span>{priceInfo}</span>}
          {deliveryTime && <span>Delivery: {deliveryTime}</span>}
          {restaurant.campus && <span>{restaurant.campus}</span>}
        </div>

        <button
          type="button"
          className="cb-btn cb-btn-navy cb-btn-sm cb-btn-block"
          onClick={() => onViewRestaurant?.(restaurant)}
        >
          View Restaurant
        </button>
      </div>
    </article>
  );
}
