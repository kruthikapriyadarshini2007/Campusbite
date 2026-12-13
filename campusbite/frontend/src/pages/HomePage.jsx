import { Link } from "react-router-dom";
import masalaDosaImg from "../assets/masala-dosa.jpg";
import vegHakkaNoodlesImg from "../assets/veg-hakka-noodles.jpg";

const FOOD_IMAGE_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 220'%3E%3Crect width='400' height='220' fill='%23FFF2E3'/%3E%3Ccircle cx='200' cy='110' r='54' fill='%23FFFFFF' stroke='%230B2545' stroke-width='4'/%3E%3Ccircle cx='200' cy='110' r='36' fill='%23F28C28' opacity='0.9'/%3E%3C/svg%3E";

function handleFoodImageError(event) {
  event.currentTarget.onerror = null;
  event.currentTarget.src = FOOD_IMAGE_FALLBACK;
}

const FEATURES = [
  {
    title: "Smart Food Discovery",
    description:
      "Search across campus-area dishes and restaurants by cuisine, dietary preference, and availability instead of scrolling blindly.",
    to: "/discover",
    linkLabel: "Explore food",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.35-4.35" />
      </svg>
    )
  },
  {
    title: "Timetable-Based Suggestions",
    description:
      "Match meal ideas to your free periods and break windows so you know what fits before your next lecture starts.",
    to: "/dashboard",
    linkLabel: "View dashboard",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    )
  },
  {
    title: "CampusCravings",
    description:
      "Can't find the cuisine or dish you want near campus? Request missing options and vote on what your campus actually craves.",
    to: "/campus-cravings",
    linkLabel: "Open CampusCravings",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    )
  },
  {
    title: "GroupBite",
    description:
      "Coordinate hostel and friend-group meals around shared budgets, dietary preferences, and class break timings.",
    to: "/group-bite",
    linkLabel: "Explore GroupBite",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    )
  },
  {
    title: "Budget Finder",
    description:
      "Set your exact meal budget—like ₹100 or ₹150—to filter suitable meals and compare options side by side.",
    to: "/budget-finder",
    linkLabel: "Find by budget",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3h12" />
        <path d="M6 8h12" />
        <path d="m6 13 8.5 8" />
        <path d="M6 13h3a4 4 0 0 0 0-8" />
      </svg>
    )
  },
  {
    title: "Campus Food Insights",
    description:
      "Aggregate student cravings and unmet food demand so campus partners and Swiggy can spot missing restaurant opportunities.",
    to: "/demand-insights",
    linkLabel: "See demand insights",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3v18h18" />
        <path d="M7 15v-4" />
        <path d="M12 15V8" />
        <path d="M17 15v-6" />
      </svg>
    )
  }
];

export default function HomePage() {
  return (
    <>
      <section className="cb-hero-section">
        <div className="cb-container">
          <div className="cb-hero-grid">
            <div>
              <span className="cb-eyebrow-pill">
                <span className="cb-eyebrow-dot" aria-hidden="true" />
                Campus Food Discovery &amp; Demand Intelligence
              </span>

              <h1 className="cb-hero-title">
                Good food. <span>Better campus days.</span>
              </h1>

              <p className="cb-hero-desc">
                Discover affordable meals, explore food around your campus and find
                what your campus loves to eat.
              </p>

              <div className="cb-hero-cta">
                <Link to="/discover" className="cb-btn cb-btn-primary">
                  Explore Food
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>
                <Link to="/signup" className="cb-btn cb-btn-secondary">
                  Join CampusBite
                </Link>
              </div>

              <div className="cb-hero-highlights">
                <div className="cb-stat-item">
                  <strong>Cuisine + Budget</strong>
                  <span>Filter by taste, diet &amp; exact rupee cap</span>
                </div>
                <div className="cb-stat-item">
                  <strong>Break-Ready</strong>
                  <span>Suggestions aligned to class breaks</span>
                </div>
                <div className="cb-stat-item">
                  <strong>Unmet Demand</strong>
                  <span>Vote for missing food around campus</span>
                </div>
              </div>
            </div>

            <div className="cb-hero-showcase" aria-label="CampusBite visual preview">
              <div className="cb-showcase-header">
                <div>
                  <div className="cb-showcase-title">Campus Meal Explorer</div>
                  <div className="cb-showcase-sub">Sample preview · Budget ₹150 &amp; 40-min break</div>
                </div>
                <span className="cb-badge-success">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  Within Budget
                </span>
              </div>

              <div className="cb-showcase-foods">
                <article className="cb-mini-food-card">
                  <div className="cb-mini-food-art warm">
                    <span className="cb-price-pill">₹110</span>
                    <img
                      className="cb-mini-food-img"
                      src={masalaDosaImg}
                      alt="Crispy Masala Dosa served with coconut chutney, tomato chutney, and sambar"
                      loading="eager"
                      onError={handleFoodImageError}
                    />
                  </div>
                  <div className="cb-mini-food-body">
                    <h4>Masala Dosa &amp; Chutney</h4>
                    <p>South Indian · Pure Veg · Quick Bite</p>
                  </div>
                </article>

                <article className="cb-mini-food-card">
                  <div className="cb-mini-food-art navy">
                    <span className="cb-price-pill">₹145</span>
                    <img
                      className="cb-mini-food-img"
                      src={vegHakkaNoodlesImg}
                      alt="Steaming Wok Veg Hakka noodle bowl with fresh stir-fried vegetables"
                      loading="eager"
                      onError={handleFoodImageError}
                    />
                  </div>
                  <div className="cb-mini-food-body">
                    <h4>Wok Veg Hakka Bowl</h4>
                    <p>Chinese · Fresh Bowl · Under ₹150</p>
                  </div>
                </article>
              </div>

              <div className="cb-showcase-gap-banner">
                <div>
                  <strong>Still not finding your craving near campus?</strong>
                  <span>Vote on CampusCravings to signal missing cuisines to Swiggy.</span>
                </div>
                <Link to="/campus-cravings" className="cb-gap-pill">
                  Request Dish
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="cb-insight-strip">
        <div className="cb-container">
          <div className="cb-insight-box">
            <div>
              <h2>More than just sorting the same menu by price</h2>
              <p>
                Having ₹150 does not help if nearby outlets still lack the cuisines you
                want. CampusBite pairs real food discovery with campus-level demand signals
                so students find better options—and campuses get more variety.
              </p>
            </div>
            <div className="cb-insight-pills">
              <span className="cb-tag-pill">Cuisine Variety</span>
              <span className="cb-tag-pill">Exact Budget Match</span>
              <span className="cb-tag-pill">Break-Time Fit</span>
              <span className="cb-tag-pill">Campus Demand Votes</span>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="cb-section">
        <div className="cb-container">
          <div className="cb-section-head">
            <span className="cb-section-label">Built For Campus Life</span>
            <h2>Everything students need from discovery to demand</h2>
            <p>
              Explore nearby meals, plan around lectures and budgets, and turn missing
              food choices into actionable campus insights.
            </p>
          </div>

          <div className="cb-feature-grid">
            {FEATURES.map((feature) => (
              <article className="cb-feature-card" key={feature.title}>
                <div>
                  <div className="cb-feature-icon" aria-hidden="true">
                    {feature.icon}
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </div>
                <Link to={feature.to} className="cb-feature-link">
                  {feature.linkLabel}
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cb-cta-band">
        <div className="cb-container">
          <div className="cb-cta-card">
            <div>
              <h2>Ready to discover what your campus wants to eat?</h2>
              <p>
                Create your student profile to unlock personalized cuisine discovery,
                budget filters, and campus food communities.
              </p>
            </div>
            <div className="cb-cta-actions">
              <Link to="/signup" className="cb-btn cb-btn-primary">
                Join CampusBite
              </Link>
              <Link to="/login" className="cb-btn cb-btn-ghost">
                Student Login
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
