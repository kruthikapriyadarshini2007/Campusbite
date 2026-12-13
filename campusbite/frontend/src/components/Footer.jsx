import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="cb-footer">
      <div className="cb-container">
        <div className="cb-footer-grid">
          <div>
            <Link className="cb-brand" to="/">
              <span className="cb-brand-mark" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 11h18" />
                  <path d="M5 11a7 7 0 0 1 14 0" />
                  <path d="M4 15h16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
                </svg>
              </span>
              <span>
                Campus<span className="cb-brand-accent">Bite</span>
              </span>
            </Link>
            <p className="cb-footer-desc">
              Discover what your campus wants to eat. Connecting student food discovery,
              budget preferences, and unmet campus cuisine demand.
            </p>
          </div>

          <div>
            <h4>Student Modules</h4>
            <ul className="cb-footer-links">
              <li><Link to="/discover">Food Discovery</Link></li>
              <li><Link to="/budget-finder">Budget Finder</Link></li>
              <li><Link to="/dashboard">Student Dashboard</Link></li>
              <li><Link to="/profile">Student Profile</Link></li>
            </ul>
          </div>

          <div>
            <h4>Campus Community</h4>
            <ul className="cb-footer-links">
              <li><Link to="/campus-cravings">CampusCravings</Link></li>
              <li><Link to="/group-bite">GroupBite</Link></li>
              <li><Link to="/demand-insights">Demand Insights</Link></li>
              <li><Link to="/signup">Join CampusBite</Link></li>
            </ul>
          </div>
        </div>

        <div className="cb-footer-bottom">
          <span>CampusBite · Swiggy Food for Thought 2.0 Hackathon Prototype</span>
          <span>Designed for campus food discovery and demand intelligence</span>
        </div>
      </div>
    </footer>
  );
}
