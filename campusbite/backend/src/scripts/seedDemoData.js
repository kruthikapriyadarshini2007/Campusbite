import dotenv from "dotenv";
dotenv.config();

import connectDB, { disconnectDB } from "../config/db.js";
import Restaurant from "../models/Restaurant.js";
import Food from "../models/Food.js";

const DEMO_RESTAURANTS = [
  {
    name: "SRU Campus Canteen",
    description: "Demo campus eatery serving affordable South Indian breakfasts, meals, and snacks.",
    campus: "SR University",
    cuisines: ["South Indian", "Snacks", "Beverages"],
    address: "Main Academic Block Ground Floor, SR University, Ananthasagar",
    location: "Inside SR University Campus",
    rating: 4.2,
    isAvailable: true,
    isDemoData: true,
    foods: [
      { name: "Masala Dosa", cuisine: "South Indian", price: 60, dietaryType: "vegetarian", preparationTimeMins: 10 },
      { name: "Idli Sambar Plate", cuisine: "South Indian", price: 45, dietaryType: "vegan", preparationTimeMins: 8 },
      { name: "Veg Meals Combo", cuisine: "South Indian", price: 110, dietaryType: "vegetarian", preparationTimeMins: 12 },
      { name: "Filter Coffee", cuisine: "Beverages", price: 25, dietaryType: "vegetarian", preparationTimeMins: 5 }
    ]
  },
  {
    name: "Hanamkonda Spice Hub",
    description: "Demo student-favorite spot near campus for Chinese bowls, fried rice, and North Indian curries.",
    campus: "SR University",
    cuisines: ["Chinese", "North Indian"],
    address: "Near SR University Gate, Warangal Highway",
    location: "0.4 km from SR University Gate",
    rating: 4.3,
    isAvailable: true,
    isDemoData: true,
    foods: [
      { name: "Veg Hakka Noodles", cuisine: "Chinese", price: 120, dietaryType: "vegan", preparationTimeMins: 15 },
      { name: "Chicken Fried Rice", cuisine: "Chinese", price: 145, dietaryType: "non-vegetarian", preparationTimeMins: 15 },
      { name: "Veg Manchurian Bowl", cuisine: "Chinese", price: 130, dietaryType: "vegan", preparationTimeMins: 15 },
      { name: "Paneer Butter Masala & 2 Naan", cuisine: "North Indian", price: 170, dietaryType: "vegetarian", preparationTimeMins: 20 }
    ]
  },
  {
    name: "Deccan Biryani Point",
    description: "Demo local biryani and grill kitchen popular for group lunch orders.",
    campus: "SR University",
    cuisines: ["Biryani", "North Indian"],
    address: "Ananthasagar Cross Road, Warangal",
    location: "0.8 km from SR University",
    rating: 4.4,
    isAvailable: true,
    isDemoData: true,
    foods: [
      { name: "Chicken Dum Biryani (Mini)", cuisine: "Biryani", price: 140, dietaryType: "non-vegetarian", preparationTimeMins: 18 },
      { name: "Paneer Dum Biryani", cuisine: "Biryani", price: 135, dietaryType: "vegetarian", preparationTimeMins: 18 },
      { name: "Egg Biryani", cuisine: "Biryani", price: 125, dietaryType: "non-vegetarian", preparationTimeMins: 15 }
    ]
  },
  {
    name: "QuickWrap & Shakes",
    description: "Demo fast-food counter offering budget wraps, sandwiches, and cold beverages.",
    campus: "SR University",
    cuisines: ["Fast Food", "Beverages"],
    address: "Hostel Road, SR University",
    location: "Near Hostel Block",
    rating: 4.0,
    isAvailable: true,
    isDemoData: true,
    foods: [
      { name: "Crispy Veg Roll", cuisine: "Fast Food", price: 85, dietaryType: "vegetarian", preparationTimeMins: 10 },
      { name: "Grilled Paneer Sandwich", cuisine: "Fast Food", price: 95, dietaryType: "vegetarian", preparationTimeMins: 12 },
      { name: "Chicken Shawarma Wrap", cuisine: "Fast Food", price: 135, dietaryType: "non-vegetarian", preparationTimeMins: 12 },
      { name: "Cold Milo Shake", cuisine: "Beverages", price: 70, dietaryType: "vegetarian", preparationTimeMins: 6 }
    ]
  }
];

async function seedDemoData() {
  await connectDB();

  let restaurantsCreated = 0;
  let foodsCreated = 0;

  for (const entry of DEMO_RESTAURANTS) {
    const { foods, ...restaurantData } = entry;

    let restaurant = await Restaurant.findOne({
      name: restaurantData.name,
      campus: restaurantData.campus
    });

    if (!restaurant) {
      restaurant = await Restaurant.create(restaurantData);
      restaurantsCreated += 1;
    }

    for (const foodItem of foods) {
      const exists = await Food.exists({
        name: foodItem.name,
        restaurant: restaurant._id
      });
      if (!exists) {
        await Food.create({
          ...foodItem,
          restaurant: restaurant._id,
          campus: restaurant.campus,
          isAvailable: true,
          isDemoData: true
        });
        foodsCreated += 1;
      }
    }
  }

  console.log(
    `Demo seed complete: ${restaurantsCreated} restaurants created, ${foodsCreated} food items created.`
  );
  await disconnectDB();
}

seedDemoData().catch(async (error) => {
  console.error("Seed failed:", error.message);
  await disconnectDB();
  process.exit(1);
});
