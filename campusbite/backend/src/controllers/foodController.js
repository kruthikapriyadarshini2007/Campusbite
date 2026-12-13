import Food from "../models/Food.js";
import Restaurant from "../models/Restaurant.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../middleware/errorMiddleware.js";
import {
  assertValidObjectId,
  escapeRegex,
  parseBooleanQuery,
  parseNonNegativeNumber,
  parsePagination,
  sanitizeStringArray
} from "../utils/validators.js";

const DIETARY_TYPES = ["vegetarian", "non-vegetarian", "vegan", "other"];

const SORT_OPTIONS = {
  price_asc: { price: 1, name: 1 },
  price_desc: { price: -1, name: 1 },
  newest: { createdAt: -1 },
  name_asc: { name: 1 }
};

export const listFoods = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (req.query.cuisine && String(req.query.cuisine).trim()) {
    const cuisines = String(req.query.cuisine)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => new RegExp(`^${escapeRegex(item)}$`, "i"));
    if (cuisines.length > 0) {
      filter.cuisine = { $in: cuisines };
    }
  }

  if (req.query.dietaryType !== undefined && String(req.query.dietaryType).trim()) {
    const requestedType = String(req.query.dietaryType).trim().toLowerCase();
    if (!DIETARY_TYPES.includes(requestedType)) {
      throw new ApiError(
        400,
        `Invalid dietaryType. Must be one of: ${DIETARY_TYPES.join(", ")}.`
      );
    }
    filter.dietaryType = requestedType;
  } else {
    const vegOnly = parseBooleanQuery(req.query.veg, "veg");
    if (vegOnly === true) {
      filter.dietaryType = { $in: ["vegetarian", "vegan"] };
    } else if (vegOnly === false) {
      filter.dietaryType = "non-vegetarian";
    }
  }

  let minPrice;
  let maxPrice;
  if (req.query.minPrice !== undefined && String(req.query.minPrice).trim() !== "") {
    minPrice = parseNonNegativeNumber(req.query.minPrice, "Query parameter 'minPrice'");
  }
  if (req.query.maxPrice !== undefined && String(req.query.maxPrice).trim() !== "") {
    maxPrice = parseNonNegativeNumber(req.query.maxPrice, "Query parameter 'maxPrice'");
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new ApiError(400, "Query parameter 'minPrice' cannot exceed 'maxPrice'.");
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const restaurantId = req.query.restaurant || req.query.restaurantId;
  if (restaurantId !== undefined && String(restaurantId).trim() !== "") {
    assertValidObjectId(restaurantId, "restaurant id");
    filter.restaurant = restaurantId;
  }

  if (req.query.campus && String(req.query.campus).trim()) {
    filter.campus = new RegExp(`^${escapeRegex(String(req.query.campus).trim())}$`, "i");
  }

  const availableQuery = req.query.isAvailable ?? req.query.availableOnly;
  const parsedAvailable = parseBooleanQuery(
    availableQuery,
    req.query.isAvailable !== undefined ? "isAvailable" : "availableOnly"
  );
  if (parsedAvailable !== undefined) {
    filter.isAvailable = parsedAvailable;
  }

  const searchTerm = (req.query.search || req.query.q || "").toString().trim();
  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), "i");
    filter.$or = [
      { name: regex },
      { description: regex },
      { cuisine: regex },
      { tags: regex }
    ];
  }

  let sortStage = { price: 1, name: 1 };
  if (req.query.sort !== undefined && String(req.query.sort).trim() !== "") {
    const sortKey = String(req.query.sort).trim();
    if (!SORT_OPTIONS[sortKey]) {
      throw new ApiError(
        400,
        `Invalid sort option. Must be one of: ${Object.keys(SORT_OPTIONS).join(", ")}.`
      );
    }
    sortStage = SORT_OPTIONS[sortKey];
  }

  const [foods, total] = await Promise.all([
    Food.find(filter)
      .populate("restaurant", "name campus address location cuisines rating isAvailable isDemoData")
      .sort(sortStage)
      .skip(skip)
      .limit(limit)
      .lean(),
    Food.countDocuments(filter)
  ]);

  res.json({
    success: true,
    count: foods.length,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    foods
  });
});

export const getFoodById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id, "food id");

  const food = await Food.findById(id)
    .populate("restaurant", "name campus address location cuisines rating isAvailable isDemoData")
    .lean();

  if (!food) {
    throw new ApiError(404, "Food item not found.");
  }

  res.json({
    success: true,
    food
  });
});

export const createFood = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    restaurant,
    campus,
    cuisine,
    price,
    dietaryType,
    isAvailable,
    imageUrl,
    preparationTimeMins,
    tags,
    isDemoData
  } = req.body;

  if (!name || typeof name !== "string" || !name.trim()) {
    throw new ApiError(400, "Food name is required.");
  }
  if (!cuisine || typeof cuisine !== "string" || !cuisine.trim()) {
    throw new ApiError(400, "Cuisine is required.");
  }
  if (price === undefined) {
    throw new ApiError(400, "Price is required.");
  }
  const parsedPrice = parseNonNegativeNumber(price, "price");

  if (dietaryType !== undefined && !DIETARY_TYPES.includes(dietaryType)) {
    throw new ApiError(
      400,
      `dietaryType must be one of: ${DIETARY_TYPES.join(", ")}.`
    );
  }

  const isAdmin = req.student.role === "admin";
  let resolvedCampus = typeof campus === "string" && campus.trim() ? campus.trim() : "SR University";

  if (!isAdmin && (restaurant === undefined || restaurant === null || restaurant === "")) {
    throw new ApiError(400, "A valid restaurant id is required when adding food items.");
  }

  if (restaurant !== undefined && restaurant !== null && restaurant !== "") {
    assertValidObjectId(restaurant, "restaurant id");
    const existingRestaurant = await Restaurant.findById(restaurant);
    if (!existingRestaurant) {
      throw new ApiError(404, "Referenced restaurant not found.");
    }

    if (!isAdmin) {
      const restaurantOwnerId = existingRestaurant.owner || existingRestaurant.createdBy;
      if (!restaurantOwnerId || restaurantOwnerId.toString() !== req.student._id.toString()) {
        throw new ApiError(403, "You can only add food items to restaurants you own.");
      }
    }

    if (!campus) {
      resolvedCampus = existingRestaurant.campus;
    }
  }

  let parsedPrepTime;
  if (preparationTimeMins !== undefined) {
    parsedPrepTime = parseNonNegativeNumber(preparationTimeMins, "preparationTimeMins");
  }

  if (isAvailable !== undefined && typeof isAvailable !== "boolean") {
    throw new ApiError(400, "isAvailable must be a boolean.");
  }

  const parsedTags = sanitizeStringArray(tags, "tags") || [];

  const food = await Food.create({
    name: name.trim(),
    description: typeof description === "string" ? description.trim() : "",
    restaurant: restaurant || undefined,
    campus: resolvedCampus,
    cuisine: cuisine.trim(),
    price: parsedPrice,
    dietaryType: dietaryType || "other",
    isAvailable: isAvailable ?? true,
    imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
    preparationTimeMins: parsedPrepTime,
    tags: parsedTags,
    createdBy: req.student._id,
    isDemoData: isAdmin ? Boolean(isDemoData) : false
  });

  const populatedFood = await Food.findById(food._id)
    .populate("restaurant", "name campus address location cuisines rating isAvailable isDemoData")
    .lean();

  res.status(201).json({
    success: true,
    message: "Food item created successfully.",
    food: populatedFood
  });
});
