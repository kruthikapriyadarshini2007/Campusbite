import Footer from "./components/Footer.jsx";
import Navbar from "./components/Navbar.jsx";
import AppRoutes from "./routes/AppRoutes.jsx";

export default function App() {
  return (
    <div className="cb-app-shell">
      <Navbar />
      <main className="cb-main">
        <AppRoutes />
      </main>
      <Footer />
    </div>
  );
}
