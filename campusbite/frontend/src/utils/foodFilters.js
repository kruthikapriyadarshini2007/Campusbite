export function normalizeText(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function normalizeDietaryType(value) {
  const normalized = normalizeText(value).replace(/_/g, "-");
  if (normalized === "veg" || normalized === "vegetarian") {
    return "vegetarian";
  }
  if (
    normalized === "non-veg" ||
    normalized === "nonveg" ||
    normalized === "non-vegetarian"
  ) {
    return "non-vegetarian";
  }
  if (normalized === "vegan") {
    return "vegan";
  }
  return normalized || "other";
}

export function getRestaurantName(food) {
  return (
    (typeof food?.restaurant === "object" ? food.restaurant?.name : food?.restaurant) ||
    food?.restaurantName ||
    ""
  );
}

/**
 * Strict dietary matching:
 * - "all": matches everything
 * - "vegetarian" (Veg): matches vegetarian and vegan dishes only (excludes non-vegetarian)
 * - "non-vegetarian" (Non-Veg): matches non-vegetarian dishes only (excludes vegetarian & vegan)
 * - "vegan" (Vegan): matches vegan dishes only
 */
export function matchesDietFilter(itemDietaryType, dietFilter) {
  if (!dietFilter || normalizeText(dietFilter) === "all") {
    return true;
  }

  const itemDiet = normalizeDietaryType(itemDietaryType);
  const filterDiet = normalizeDietaryType(dietFilter);

  if (filterDiet === "vegetarian") {
    return itemDiet === "vegetarian" || itemDiet === "vegan";
  }
  if (filterDiet === "non-vegetarian") {
    return itemDiet === "non-vegetarian";
  }
  if (filterDiet === "vegan") {
    return itemDiet === "vegan";
  }
  return itemDiet === filterDiet;
}

/**
 * Filter food items using strict AND logic across all active filters:
 * searchQuery AND cuisine AND dietFilter AND maxPrice.
 */
export function filterFoods(foods, { searchQuery = "", cuisine = "All", dietFilter = "all", maxPrice = "" } = {}) {
  const q = normalizeText(searchQuery);
  const targetCuisine = normalizeText(cuisine);
  const hasBudgetCap = maxPrice !== "" && maxPrice !== null && maxPrice !== undefined;
  const budgetCap = hasBudgetCap ? Number(maxPrice) : null;

  return foods.filter((food) => {
    const restName = normalizeText(getRestaurantName(food));
    const foodName = normalizeText(food.name);
    const foodCuisine = normalizeText(food.cuisine);

    const matchesQuery =
      !q || foodName.includes(q) || foodCuisine.includes(q) || restName.includes(q);

    const matchesCuisine =
      !cuisine || targetCuisine === "all" || foodCuisine === targetCuisine;

    const matchesDiet = matchesDietFilter(food.dietaryType, dietFilter);

    const matchesPrice =
      !hasBudgetCap ||
      !Number.isFinite(budgetCap) ||
      Number(food.price) <= budgetCap;

    return matchesQuery && matchesCuisine && matchesDiet && matchesPrice;
  });
}

/**
 * Filter restaurants using strict AND logic across all active filters:
 * searchQuery AND cuisine AND (if dishes are loaded, at least one dish matching cuisine + dietFilter + maxPrice).
 */
export function filterRestaurants(
  restaurants,
  foods,
  { searchQuery = "", cuisine = "All", dietFilter = "all", maxPrice = "" } = {}
) {
  const q = normalizeText(searchQuery);
  const targetCuisine = normalizeText(cuisine);
  const hasBudgetCap = maxPrice !== "" && maxPrice !== null && maxPrice !== undefined;
  const budgetCap = hasBudgetCap ? Number(maxPrice) : null;
  const hasDietFilter = Boolean(dietFilter && normalizeText(dietFilter) !== "all");

  return restaurants.filter((restaurant) => {
    const cuisines = Array.isArray(restaurant.cuisines)
      ? restaurant.cuisines
      : [restaurant.cuisine].filter(Boolean);

    const matchesQuery =
      !q ||
      normalizeText(restaurant.name).includes(q) ||
      cuisines.some((c) => normalizeText(c).includes(q)) ||
      normalizeText(restaurant.campus).includes(q);

    const matchesCuisine =
      !cuisine ||
      targetCuisine === "all" ||
      cuisines.some((c) => normalizeText(c) === targetCuisine);

    if (!matchesQuery || !matchesCuisine) {
      return false;
    }

    const restNameNormalized = normalizeText(restaurant.name);
    const restDishes = foods.filter((food) => {
      const restId = typeof food.restaurant === "object" ? food.restaurant?._id : null;
      const foodRestName = normalizeText(getRestaurantName(food));
      return (restaurant._id && restId === restaurant._id) || foodRestName === restNameNormalized;
    });

    if (restDishes.length > 0) {
      return restDishes.some((dish) => {
        const dishMatchesCuisine =
          !cuisine || targetCuisine === "all" || normalizeText(dish.cuisine) === targetCuisine;
        const dishMatchesDiet = matchesDietFilter(dish.dietaryType, dietFilter);
        const dishMatchesPrice =
          !hasBudgetCap ||
          !Number.isFinite(budgetCap) ||
          Number(dish.price) <= budgetCap;

        return dishMatchesCuisine && dishMatchesDiet && dishMatchesPrice;
      });
    }

    if (hasDietFilter) {
      if (Array.isArray(restaurant.dietaryTypes)) {
        return restaurant.dietaryTypes.some((d) => matchesDietFilter(d, dietFilter));
      }
      return false;
    }

    return true;
  });
}
