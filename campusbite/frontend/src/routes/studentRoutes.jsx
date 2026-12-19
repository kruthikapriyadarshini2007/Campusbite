import BudgetFinder from "../pages/BudgetFinder.jsx";
import FoodDiscovery from "../pages/FoodDiscovery.jsx";
import HomePage from "../pages/HomePage.jsx";
import Login from "../pages/Login.jsx";
import Profile from "../pages/Profile.jsx";
import Signup from "../pages/Signup.jsx";
import StudentDashboard from "../pages/StudentDashboard.jsx";

/**
 * Developer 1 (Student Frontend) route definitions.
 */
export const studentRoutes = [
  { path: "/", element: <HomePage /> },
  { path: "/login", element: <Login /> },
  { path: "/signup", element: <Signup /> },
  { path: "/dashboard", element: <StudentDashboard /> },
  { path: "/profile", element: <Profile /> },
  { path: "/discover", element: <FoodDiscovery /> },
  { path: "/budget-finder", element: <BudgetFinder /> }
];
