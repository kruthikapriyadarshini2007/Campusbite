import { Link } from "react-router-dom";

export default function ModulePlaceholder({
  badge,
  title,
  description,
  primaryAction = { label: "Back to Home", to: "/" },
  secondaryAction = { label: "Create Student Account", to: "/signup" }
}) {
  return (
    <section className="cb-placeholder-wrap">
      <div className="cb-container">
        <div className="cb-placeholder-card">
          <span className="cb-placeholder-badge">{badge}</span>
          <h1>{title}</h1>
          <p>{description}</p>
          <div className="cb-placeholder-actions">
            <Link to={primaryAction.to} className="cb-btn cb-btn-primary">
              {primaryAction.label}
            </Link>
            {secondaryAction && (
              <Link to={secondaryAction.to} className="cb-btn cb-btn-secondary">
                {secondaryAction.label}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
