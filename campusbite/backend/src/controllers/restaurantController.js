import Restaurant from "../models/Restaurant.js";
import Food from "../models/Food.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../middleware/errorMiddleware.js";
import {
  assertValidObjectId,
  escapeRegex,
  parseBooleanQuery,
  parsePagination,
  sanitizeStringArray
} from "../utils/validators.js";

export const listRestaurants = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};

  if (req.query.campus && String(req.query.campus).trim()) {
    filter.campus = new RegExp(`^${escapeRegex(String(req.query.campus).trim())}$`, "i");
  }

  if (req.query.cuisine && String(req.query.cuisine).trim()) {
    const cuisineList = String(req.query.cuisine)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => new RegExp(`^${escapeRegex(item)}$`, "i"));
    if (cuisineList.length > 0) {
      filter.cuisines = { $in: cuisineList };
    }
  }

  const isAvailable = parseBooleanQuery(req.query.isAvailable, "isAvailable");
  if (isAvailable !== undefined) {
    filter.isAvailable = isAvailable;
  }

  if (req.query.minRating !== undefined) {
    const minRating = Number(req.query.minRating);
    if (!Number.isFinite(minRating) || minRating < 0 || minRating > 5) {
      throw new ApiError(400, "Query parameter 'minRating' must be between 0 and 5.");
    }
    filter.rating = { $gte: minRating };
  }

  const searchTerm = (req.query.search || req.query.q || "").toString().trim();
  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), "i");
    filter.$or = [
      { name: regex },
      { description: regex },
      { address: regex },
      { location: regex },
      { cuisines: regex }
    ];
  }

  const [restaurants, total] = await Promise.all([
    Restaurant.find(filter)
      .sort({ isAvailable: -1, rating: -1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Restaurant.countDocuments(filter)
  ]);

  res.json({
    success: true,
    count: restaurants.length,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    restaurants
  });
});

export const getRestaurantById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertValidObjectId(id, "restaurant id");

  const restaurant = await Restaurant.findById(id).lean();
  if (!restaurant) {
    throw new ApiError(404, "Restaurant not found.");
  }

  const menuItems = await Food.find({ restaurant: id })
    .sort({ isAvailable: -1, price: 1, name: 1 })
    .lean();

  res.json({
    success: true,
    restaurant,
    menuItems
  });
});

export const createRestaurant = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    campus,
    cuisines,
    address,
    location,
    rating,
    isAvailable,
    imageUrl,
    isDemoData
  } = req.body;

  if (!name || typeof name !== "string" || !name.trim()) {
    throw new ApiError(400, "Restaurant name is required.");
  }
  if (!campus || typeof campus !== "string" || !campus.trim()) {
    throw new ApiError(400, "Campus is required.");
  }

  const parsedCuisines = sanitizeStringArray(cuisines, "cuisines") || [];

  let parsedRating = null;
  if (rating !== undefined && rating !== null) {
    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 0 || numericRating > 5) {
      throw new ApiError(400, "rating must be a number between 0 and 5.");
    }
    parsedRating = numericRating;
  }

  if (isAvailable !== undefined && typeof isAvailable !== "boolean") {
    throw new ApiError(400, "isAvailable must be a boolean.");
  }

  const restaurant = await Restaurant.create({
    name: name.trim(),
    description: typeof description === "string" ? description.trim() : "",
    campus: campus.trim(),
    cuisines: parsedCuisines,
    address: typeof address === "string" ? address.trim() : "",
    location: typeof location === "string" ? location.trim() : "",
    rating: parsedRating,
    isAvailable: isAvailable ?? true,
    imageUrl: typeof imageUrl === "string" ? imageUrl.trim() : "",
    owner: req.student._id,
    createdBy: req.student._id,
    isDemoData: req.student.role === "admin" ? Boolean(isDemoData) : false
  });

  res.status(201).json({
    success: true,
    message: "Restaurant created successfully.",
    restaurant
  });
});
