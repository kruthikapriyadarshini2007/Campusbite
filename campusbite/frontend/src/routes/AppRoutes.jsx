import { Route, Routes } from "react-router-dom";
import NotFound from "../pages/NotFound.jsx";
import { studentRoutes } from "./studentRoutes.jsx";
import { teamRoutes } from "./teamRoutes.jsx";

export default function AppRoutes() {
  return (
    <Routes>
      {studentRoutes.map(({ path, element }) => (
        <Route key={path} path={path} element={element} />
      ))}
      {teamRoutes.map(({ path, element }) => (
        <Route key={path} path={path} element={element} />
      ))}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
