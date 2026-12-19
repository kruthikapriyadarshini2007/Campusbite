import { Navigate } from "react-router-dom";
import DemandDashboard from "../pages/DemandDashboard.jsx";
import GroupBite from "../pages/GroupBite.jsx";
import ModulePlaceholder from "../pages/ModulePlaceholder.jsx";

/**
 * Teammate-owned module route definitions.
 */
export const teamRoutes = [
  {
    path: "/campus-cravings",
    element: (
      <ModulePlaceholder
        badge="Team Module Placeholder"
        title="CampusCravings"
        description="Submit missing cuisine requests and upvote what your campus wants to eat. This module is coordinated with the CampusCravings backend/UI owner."
        primaryAction={{ label: "Back to Home", to: "/" }}
        secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
      />
    )
  },
  {
    path: "/groupbite",
    element: <GroupBite />
  },
  {
    path: "/group-bite",
    element: <Navigate to="/groupbite" replace />
  },
  {
    path: "/demand-insights",
    element: <DemandDashboard />
  }
];
