import chickenTikkaBowlImg from "../assets/chicken-tikka-bowl.jpg";
import idliSambarImg from "../assets/idli-sambar.jpg";
import masalaDosaImg from "../assets/masala-dosa.jpg";
import paneerBowlImg from "../assets/paneer-bowl.jpg";
import penneArrabbiataImg from "../assets/penne-arrabbiata.jpg";
import punuguluChaiImg from "../assets/punugulu-chai.jpg";
import quinoaChickpeaBowlImg from "../assets/quinoa-chickpea-bowl.jpg";
import schezwanFriedRiceImg from "../assets/schezwan-fried-rice.jpg";
import vegBurgerFriesImg from "../assets/veg-burger-fries.jpg";
import vegHakkaNoodlesImg from "../assets/veg-hakka-noodles.jpg";

export const DEMO_FOODS = [
  {
    _id: "demo-food-1",
    name: "Masala Dosa & Chutney",
    restaurant: { _id: "demo-rest-1", name: "Campus Tiffin House" },
    cuisine: "South Indian",
    price: 110,
    dietaryType: "vegetarian",
    rating: 4.6,
    isAvailable: true,
    prepTimeMinutes: 12,
    description: "Crispy golden dosa with spiced potato filling, coconut chutney, tomato chutney, and hot sambar.",
    image: masalaDosaImg,
    imageAlt: "Crispy golden Masala Dosa served with coconut chutney, tomato chutney, and sambar",
    isDemoData: true
  },
  {
    _id: "demo-food-2",
    name: "Wok Veg Hakka Bowl",
    restaurant: { _id: "demo-rest-2", name: "Spice Route Express" },
    cuisine: "Chinese",
    price: 145,
    dietaryType: "vegetarian",
    rating: 4.4,
    isAvailable: true,
    prepTimeMinutes: 15,
    description: "Wok-tossed noodles with crisp bell peppers, carrots, cabbage, and spring onions.",
    image: vegHakkaNoodlesImg,
    imageAlt: "Steaming Wok Veg Hakka noodle bowl with stir-fried vegetables and chopsticks",
    isDemoData: true
  },
  {
    _id: "demo-food-3",
    name: "Paneer Butter Masala Bowl",
    restaurant: { _id: "demo-rest-3", name: "North Block Kitchen" },
    cuisine: "North Indian",
    price: 150,
    dietaryType: "vegetarian",
    rating: 4.7,
    isAvailable: true,
    prepTimeMinutes: 18,
    description: "Fragrant jeera rice paired with rich paneer butter masala and fresh coriander.",
    image: paneerBowlImg,
    imageAlt: "North Indian Paneer Butter Masala Rice Bowl with jeera rice and coriander",
    isDemoData: true
  },
  {
    _id: "demo-food-4",
    name: "Crispy Veg Burger & Fries",
    restaurant: { _id: "demo-rest-4", name: "Quad Bites Café" },
    cuisine: "Fast Food",
    price: 125,
    dietaryType: "vegetarian",
    rating: 4.2,
    isAvailable: true,
    prepTimeMinutes: 14,
    description: "Toasted sesame bun with herb patty, lettuce, house sauce, and seasoned fries.",
    image: vegBurgerFriesImg,
    imageAlt: "Crispy herb veggie burger with melted cheese and seasoned french fries on a wooden tray",
    isDemoData: true
  },
  {
    _id: "demo-food-5",
    name: "Quinoa & Chickpea Sprout Bowl",
    restaurant: { _id: "demo-rest-5", name: "Green Bowl Studio" },
    cuisine: "Healthy Food",
    price: 165,
    dietaryType: "vegan",
    rating: 4.5,
    isAvailable: true,
    prepTimeMinutes: 10,
    description: "Protein-rich quinoa, spiced chickpeas, cucumber, cherry tomatoes, and lemon-herb dressing.",
    image: quinoaChickpeaBowlImg,
    imageAlt: "Quinoa and roasted chickpea sprout bowl with avocado, cucumber, and cherry tomatoes",
    isDemoData: true
  },
  {
    _id: "demo-food-6",
    name: "Penne Arrabbiata Pasta",
    restaurant: { _id: "demo-rest-6", name: "Bella Campus Bistro" },
    cuisine: "Italian",
    price: 185,
    dietaryType: "vegetarian",
    rating: 4.3,
    isAvailable: true,
    prepTimeMinutes: 20,
    description: "Al dente penne pasta tossed in garlic-chilli tomato sauce with fresh basil.",
    image: penneArrabbiataImg,
    imageAlt: "Italian Penne Arrabbiata pasta in spicy tomato sauce topped with basil and parmesan",
    isDemoData: true
  },
  {
    _id: "demo-food-7",
    name: "Punugulu & Ginger Chai Combo",
    restaurant: { _id: "demo-rest-1", name: "Campus Tiffin House" },
    cuisine: "Snacks",
    price: 65,
    dietaryType: "vegetarian",
    rating: 4.8,
    isAvailable: true,
    prepTimeMinutes: 8,
    description: "Hot crispy lentil fritters served with spicy peanut chutney and freshly brewed ginger tea.",
    image: punuguluChaiImg,
    imageAlt: "Golden crispy Punugulu fritters with peanut chutney and steaming ginger masala chai",
    isDemoData: true
  },
  {
    _id: "demo-food-8",
    name: "Chicken Tikka Rice Bowl",
    restaurant: { _id: "demo-rest-3", name: "North Block Kitchen" },
    cuisine: "North Indian",
    price: 190,
    dietaryType: "non-vegetarian",
    rating: 4.6,
    isAvailable: true,
    prepTimeMinutes: 18,
    description: "Char-grilled chicken tikka over spiced basmati rice with mint yogurt dip.",
    image: chickenTikkaBowlImg,
    imageAlt: "Char-grilled Chicken Tikka Rice Bowl served with red onions, lime, and mint yogurt dip",
    isDemoData: true
  },
  {
    _id: "demo-food-9",
    name: "Schezwan Chicken Fried Rice",
    restaurant: { _id: "demo-rest-2", name: "Spice Route Express" },
    cuisine: "Chinese",
    price: 160,
    dietaryType: "non-vegetarian",
    rating: 4.4,
    isAvailable: true,
    prepTimeMinutes: 16,
    description: "Smoky wok-fried rice with tender chicken strips and house Schezwan pepper sauce.",
    image: schezwanFriedRiceImg,
    imageAlt: "Smoky Schezwan Chicken Fried Rice bowl with bell peppers, carrots, and spring onions",
    isDemoData: true
  },
  {
    _id: "demo-food-10",
    name: "Idli Sambar Plate (4 pcs)",
    restaurant: { _id: "demo-rest-1", name: "Campus Tiffin House" },
    cuisine: "South Indian",
    price: 75,
    dietaryType: "vegan",
    rating: 4.7,
    isAvailable: true,
    prepTimeMinutes: 7,
    description: "Steamed fluffy rice cakes served with lentil sambar and twin chutneys.",
    image: idliSambarImg,
    imageAlt: "Four steamed white Idlis served with lentil sambar, coconut chutney, and tomato chutney",
    isDemoData: true
  }
];

export const DEMO_RESTAURANTS = [
  {
    _id: "demo-rest-1",
    name: "Campus Tiffin House",
    campus: "SR University Gate 1",
    cuisines: ["South Indian", "Snacks"],
    rating: 4.7,
    priceInfo: "Meals ₹60 – ₹130",
    address: "Academic Block Road, Gate 1",
    image: masalaDosaImg,
    imageAlt: "South Indian Masala Dosa and chutneys from Campus Tiffin House",
    isDemoData: true
  },
  {
    _id: "demo-rest-2",
    name: "Spice Route Express",
    campus: "Hostel Hub Lane",
    cuisines: ["Chinese", "Fast Food"],
    rating: 4.4,
    priceInfo: "Bowls ₹120 – ₹180",
    address: "Near Hostel Plaza, Ananthasagar",
    image: vegHakkaNoodlesImg,
    imageAlt: "Wok Veg Hakka noodle bowl from Spice Route Express",
    isDemoData: true
  },
  {
    _id: "demo-rest-3",
    name: "North Block Kitchen",
    campus: "Central Food Court",
    cuisines: ["North Indian", "Healthy Food"],
    rating: 4.6,
    priceInfo: "Bowls ₹130 – ₹210",
    address: "Central Student Courtyard",
    image: paneerBowlImg,
    imageAlt: "Paneer Butter Masala Rice Bowl from North Block Kitchen",
    isDemoData: true
  },
  {
    _id: "demo-rest-4",
    name: "Green Bowl Studio",
    campus: "Sports Complex Corner",
    cuisines: ["Healthy Food", "Italian"],
    rating: 4.5,
    priceInfo: "Meals ₹140 – ₹220",
    address: "Opposite Main Library",
    image: quinoaChickpeaBowlImg,
    imageAlt: "Fresh quinoa and chickpea salad bowl from Green Bowl Studio",
    isDemoData: true
  }
];

export const DEMO_TIMETABLE = {
  isDemoData: true,
  day: "Today's Schedule Preview",
  nextFreePeriod: {
    label: "Lunch Break",
    startTime: "13:10",
    endTime: "13:50",
    durationMinutes: 40
  },
  upcomingBreaks: [
    { label: "Morning Gap", startTime: "10:40", endTime: "11:05", durationMinutes: 25 },
    { label: "Lunch Break", startTime: "13:10", endTime: "13:50", durationMinutes: 40 },
    { label: "Evening Break", startTime: "16:15", endTime: "17:00", durationMinutes: 45 }
  ]
};
