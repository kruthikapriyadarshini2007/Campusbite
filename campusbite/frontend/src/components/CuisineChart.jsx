const toSafeNumber = (value) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
};

export default function CuisineChart({
  title,
  subtitle,
  items = [],
  variant = "dual-bar",
  emptyMessage = "No chart data available yet."
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return (
      <section className="dm-card">
        <div className="dm-card-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="dm-muted">{subtitle}</p>}
          </div>
        </div>
        <p className="dm-empty">{emptyMessage}</p>
      </section>
    );
  }

  const maxPrimary = Math.max(
    1,
    ...items.map((item) => toSafeNumber(item.primaryValue ?? item.votes ?? item.count))
  );
  const maxSecondary = Math.max(
    1,
    ...items.map((item) => toSafeNumber(item.secondaryValue ?? item.requests))
  );

  return (
    <section className="dm-card">
      <div className="dm-card-header">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="dm-muted">{subtitle}</p>}
        </div>
        {variant === "dual-bar" && (
          <div className="dm-legend">
            <span><i className="dm-dot dm-dot-orange" /> Votes</span>
            <span><i className="dm-dot dm-dot-navy" /> Requests</span>
          </div>
        )}
      </div>

      {variant === "trend" ? (
        <div className="dm-trend-chart" role="img" aria-label={title}>
          <div className="dm-trend-columns">
            {items.map((item, idx) => {
              const votes = toSafeNumber(item.primaryValue ?? item.votes);
              const requests = toSafeNumber(item.secondaryValue ?? item.requests);
              const voteHeight = votes > 0 ? Math.max(6, Math.round((votes / maxPrimary) * 100)) : 0;
              const reqHeight = requests > 0 ? Math.max(6, Math.round((requests / maxSecondary) * 100)) : 0;

              return (
                <div key={`${item.label}-${idx}`} className="dm-trend-col">
                  <div className="dm-trend-bars">
                    <div
                      className="dm-trend-bar dm-trend-bar-navy"
                      style={{ height: `${reqHeight}%` }}
                      title={`${item.label}: ${requests} requests`}
                    />
                    <div
                      className="dm-trend-bar dm-trend-bar-orange"
                      style={{ height: `${voteHeight}%` }}
                      title={`${item.label}: ${votes} votes`}
                    />
                  </div>
                  <span className="dm-trend-value">{votes}v / {requests}r</span>
                  <span className="dm-trend-label">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <ul className="dm-bar-list">
          {items.map((item, idx) => {
            const primary = toSafeNumber(item.primaryValue ?? item.votes ?? item.count);
            const secondary = toSafeNumber(item.secondaryValue ?? item.requests);
            const primaryPct = Math.round((primary / maxPrimary) * 100);
            const secondaryPct = Math.round((secondary / maxSecondary) * 100);

            return (
              <li key={`${item.label}-${idx}`} className="dm-bar-row">
                <div className="dm-bar-label-row">
                  <strong>{item.label}</strong>
                  <span className="dm-muted dm-small">
                    {item.metricText ||
                      (variant === "dual-bar"
                        ? `${primary} votes · ${secondary} requests`
                        : `${primary} requests`)}
                  </span>
                </div>

                <div className="dm-track">
                  <div
                    className={`dm-fill ${variant === "single-navy" ? "dm-fill-navy" : "dm-fill-orange"}`}
                    style={{ width: `${Math.max(primary > 0 ? 4 : 0, primaryPct)}%` }}
                  />
                </div>

                {variant === "dual-bar" && (
                  <div className="dm-track dm-track-thin">
                    <div
                      className="dm-fill dm-fill-navy"
                      style={{ width: `${Math.max(secondary > 0 ? 4 : 0, secondaryPct)}%` }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
