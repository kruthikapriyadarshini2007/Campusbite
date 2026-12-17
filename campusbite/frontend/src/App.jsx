import { useEffect, useState } from "react";
import { getHealth } from "./services/api.js";
import DemandDashboard from "./pages/DemandDashboard.jsx";

const features = [
  ["Discover Food", "Browse campus food options and filter by cuisine or price."],
  ["Timetable Bites", "Get meal ideas that fit your free periods and break times."],
  ["CampusCravings", "Request missing cuisines and vote for what your campus wants."],
  ["GroupBite", "Coordinate group meals around everyone's preferences and budget."],
  ["Demand Insights", "Turn student requests into campus-level demand signals."]
];

export default function App() {
  const [apiStatus, setApiStatus] = useState("Not checked");
  const [showDemandDashboard, setShowDemandDashboard] = useState(
    window.location.hash === "#demand-insights"
  );

  useEffect(() => {
    function handleHashChange() {
      setShowDemandDashboard(window.location.hash === "#demand-insights");
    }

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  async function checkApi() {
    try {
      const data = await getHealth();
      setApiStatus(data.status === "ok" ? "Connected" : "Unexpected response");
    } catch {
      setApiStatus("Not connected — start the backend");
    }
  }

  if (showDemandDashboard) {
    return (
      <main>
        <nav className="navbar">
          <a className="brand" href="#home">
            Campus<span>Bite</span>
          </a>
          <div className="nav-links">
            <a href="#home">Home</a>
          </div>
        </nav>

        <DemandDashboard />
      </main>
    );
  }

  return (
    <main className="page-shell" id="home">
      <nav className="navbar">
        <a className="brand" href="#home">
          Campus<span>Bite</span>
        </a>
        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#about">About</a>
          <a href="#demand-insights">Demand Insights</a>
        </div>
      </nav>

      <section className="hero">
        <p className="eyebrow">FOOD THAT FITS CAMPUS LIFE</p>
        <h1>Discover what your campus <span>wants to eat.</span></h1>
        <p className="hero-copy">
          Find food that fits your budget and schedule, request the cuisines
          you are missing, and plan meals with friends.
        </p>
        <div className="hero-actions">
          <a className="button primary" href="#features">Explore features</a>
          <button className="button secondary" onClick={checkApi}>
            Check API connection
          </button>
        </div>
        <p className="status" role="status">Backend status: {apiStatus}</p>
      </section>

      <section id="features" className="section">
        <p className="eyebrow">THE CAMPUSBITE EXPERIENCE</p>
        <h2>One campus. Better food choices.</h2>
        <div className="feature-grid">
          {features.map(([title, description], index) => (
            <article className="feature-card" key={title}>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>

              {title === "Demand Insights" ? (
                <a className="coming-soon" href="#demand-insights">
                  Open Demand Dashboard →
                </a>
              ) : (
                <span className="coming-soon">
                  Starter UI · Feature in development
                </span>
              )}
            </article>
          ))}
        </div>
      </section>

      <section id="about" className="footer-note">
        <h2>Built around real student needs.</h2>
        <p>Starting with campus research at SR University.</p>
      </section>

      <footer>
        CampusBite · Student food discovery and demand intelligence
      </footer>
    </main>
  );
}