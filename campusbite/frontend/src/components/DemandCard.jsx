export default function DemandCard({
  title,
  value,
  subtitle,
  badge,
  accent = "default"
}) {
  return (
    <article className={`dm-kpi-card dm-accent-${accent}`}>
      <div className="dm-kpi-top">
        <span className="dm-kpi-title">{title}</span>
        {badge && <span className="dm-kpi-badge">{badge}</span>}
      </div>
      <strong className="dm-kpi-value">{value}</strong>
      {subtitle && <p className="dm-kpi-subtitle">{subtitle}</p>}
    </article>
  );
}
