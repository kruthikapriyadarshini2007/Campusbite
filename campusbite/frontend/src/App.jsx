import { Route, Routes } from "react-router-dom";
import Footer from "./components/Footer.jsx";
import Navbar from "./components/Navbar.jsx";
import HomePage from "./pages/HomePage.jsx";
import Login from "./pages/Login.jsx";
import ModulePlaceholder from "./pages/ModulePlaceholder.jsx";
import Signup from "./pages/Signup.jsx";

export default function App() {
  return (
    <div className="cb-app-shell">
      <Navbar />
      <main className="cb-main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          {/* Phase 2 Student Frontend Modules */}
          <Route
            path="/dashboard"
            element={
              <ModulePlaceholder
                badge="Phase 2 · Student Module"
                title="Student Dashboard"
                description="Your personalized campus meal feed, timetable-based break suggestions, and budget picks will be built here in Phase 2."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Log in", to: "/login" }}
              />
            }
          />
          <Route
            path="/profile"
            element={
              <ModulePlaceholder
                badge="Phase 2 · Student Module"
                title="Student Profile & Preferences"
                description="Manage your preferred cuisines, dietary preferences, and usual meal budget here in Phase 2."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Log in", to: "/login" }}
              />
            }
          />

          {/* Phase 3 Student Frontend Modules */}
          <Route
            path="/discover"
            element={
              <ModulePlaceholder
                badge="Phase 3 · Student Module"
                title="Food Discovery"
                description="Search dishes and restaurants around campus with cuisine, dietary, and price filters in Phase 3."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
              />
            }
          />
          <Route
            path="/budget-finder"
            element={
              <ModulePlaceholder
                badge="Phase 3 · Student Module"
                title="Budget Finder"
                description="Find good food strictly within your budget cap and compare meal options side by side in Phase 3."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
              />
            }
          />

          {/* Teammate-Owned Modules (Placeholder routes until integrated) */}
          <Route
            path="/campus-cravings"
            element={
              <ModulePlaceholder
                badge="Team Module Placeholder"
                title="CampusCravings"
                description="Submit missing cuisine requests and upvote what your campus wants to eat. This module is coordinated with the CampusCravings backend/UI owner."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
              />
            }
          />
          <Route
            path="/group-bite"
            element={
              <ModulePlaceholder
                badge="Team Module Placeholder"
                title="GroupBite"
                description="Coordinate group meals with friends based on shared budgets and lecture breaks. This module is owned by Developer 3."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
              />
            }
          />
          <Route
            path="/demand-insights"
            element={
              <ModulePlaceholder
                badge="Team Module Placeholder"
                title="Campus Food Demand Insights"
                description="Aggregated campus craving analytics and restaurant opportunity signals. This module is coordinated with Developers 3 and 4."
                primaryAction={{ label: "Back to Home", to: "/" }}
                secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
              />
            }
          />

          <Route
            path="*"
            element={
              <ModulePlaceholder
                badge="404 · Not Found"
                title="We couldn't find that page"
                description="The page you requested does not exist on CampusBite. Head back to the landing page to continue exploring."
                primaryAction={{ label: "Go to Home", to: "/" }}
                secondaryAction={{ label: "Student Login", to: "/login" }}
              />
            }
          />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
