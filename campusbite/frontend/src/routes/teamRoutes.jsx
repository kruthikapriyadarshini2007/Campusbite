import { Navigate } from "react-router-dom";
import ModulePlaceholder from "../pages/ModulePlaceholder.jsx";

/**
 * Teammate-owned module route definitions.
 * When a teammate's page component (e.g., GroupBite.jsx) is merged into develop,
 * import it here and replace the corresponding ModulePlaceholder element.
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
    element: (
      <ModulePlaceholder
        badge="Team Module Placeholder"
        title="GroupBite"
        description="Coordinate group meals with friends based on shared budgets and lecture breaks. This module is owned by Developer 3."
        primaryAction={{ label: "Back to Home", to: "/" }}
        secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
      />
    )
  },
  {
    path: "/group-bite",
    element: <Navigate to="/groupbite" replace />
  },
  {
    path: "/demand-insights",
    element: (
      <ModulePlaceholder
        badge="Team Module Placeholder"
        title="Campus Food Demand Insights"
        description="Aggregated campus craving analytics and restaurant opportunity signals. This module is coordinated with Developers 3 and 4."
        primaryAction={{ label: "Back to Home", to: "/" }}
        secondaryAction={{ label: "Join CampusBite", to: "/signup" }}
      />
    )
  }
];
