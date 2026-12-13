import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { getCurrentSession, logoutStudent } from "../services/authService.js";

const NAV_ITEMS = [
  { label: "Discover", to: "/discover" },
  { label: "CampusCravings", to: "/campus-cravings" },
  { label: "GroupBite", to: "/group-bite" },
  { label: "Demand Insights", to: "/demand-insights" }
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [session, setSession] = useState(() => getCurrentSession());
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function syncAuth() {
      setSession(getCurrentSession());
    }
    window.addEventListener("campusbite-auth-change", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("campusbite-auth-change", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  function handleLogout() {
    logoutStudent();
    setMenuOpen(false);
    navigate("/");
  }

  const studentName = session?.student?.name || "Student";
  const initial = studentName.charAt(0).toUpperCase();

  return (
    <header className="cb-navbar-wrap">
      <div className="cb-container">
        <nav className="cb-navbar" aria-label="Main navigation">
          <Link className="cb-brand" to="/" aria-label="CampusBite Home">
            <span className="cb-brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 11h18" />
                <path d="M5 11a7 7 0 0 1 14 0" />
                <path d="M4 15h16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
                <path d="M12 4V2" />
              </svg>
            </span>
            <span>
              Campus<span className="cb-brand-accent">Bite</span>
            </span>
          </Link>

          <div className="cb-nav-links">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
              >
                {item.label}
              </NavLink>
            ))}
          </div>

          <div className="cb-nav-actions">
            {session ? (
              <>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
                >
                  Dashboard
                </NavLink>
                <NavLink
                  to="/profile"
                  className={({ isActive }) => `cb-nav-profile-pill${isActive ? " active" : ""}`}
                >
                  <span className="cb-avatar-dot" aria-hidden="true">{initial}</span>
                  <span>{studentName}</span>
                </NavLink>
                <button type="button" className="cb-btn cb-btn-ghost" onClick={handleLogout}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/login"
                  className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
                >
                  Login
                </NavLink>
                <Link to="/signup" className="cb-btn cb-btn-primary cb-btn-sm">
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="cb-menu-toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </nav>
      </div>

      <div className={`cb-mobile-drawer${menuOpen ? " open" : ""}`}>
        <div className="cb-mobile-nav-list">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        <div className="cb-mobile-nav-actions">
          {session ? (
            <>
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
              >
                Dashboard
              </NavLink>
              <NavLink
                to="/profile"
                className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
              >
                Profile ({studentName})
              </NavLink>
              <button type="button" className="cb-btn cb-btn-ghost cb-btn-block" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) => `cb-nav-link${isActive ? " active" : ""}`}
              >
                Login
              </NavLink>
              <Link to="/signup" className="cb-btn cb-btn-primary cb-btn-block">
                Get Started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
