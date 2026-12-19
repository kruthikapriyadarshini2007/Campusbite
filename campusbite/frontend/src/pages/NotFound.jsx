import ModulePlaceholder from "./ModulePlaceholder.jsx";

export default function NotFound() {
  return (
    <ModulePlaceholder
      badge="404 · Not Found"
      title="We couldn't find that page"
      description="The page you requested does not exist on CampusBite. Head back to the landing page to continue exploring."
      primaryAction={{ label: "Go to Home", to: "/" }}
      secondaryAction={{ label: "Student Login", to: "/login" }}
    />
  );
}
