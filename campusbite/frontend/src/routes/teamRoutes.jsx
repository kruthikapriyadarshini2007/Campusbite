import { Navigate } from "react-router-dom";
import CampusCravings from "../pages/CampusCravings.jsx";
import DemandDashboard from "../pages/DemandDashboard.jsx";
import GroupBite from "../pages/GroupBite.jsx";

/**
 * Teammate-owned and shared module route definitions.
 */
export const teamRoutes = [
  {
    path: "/campus-cravings",
    element: <CampusCravings />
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
