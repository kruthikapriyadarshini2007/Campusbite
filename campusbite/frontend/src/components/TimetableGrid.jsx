import { WEEK_DAYS, computeDayTimeline } from "../utils/timetableUtils.js";

export default function TimetableGrid({
  entries,
  selectedDay,
  selectedBreakId,
  onSelectDay,
  onSelectBreak,
  onRemoveEntry
}) {
  const daysToShow = selectedDay === "All" ? WEEK_DAYS : [selectedDay];

  return (
    <section className="tt-card" aria-labelledby="tt-grid-heading">
      <div className="tt-card-header">
        <div>
          <h2 id="tt-grid-heading">Weekly Schedule &amp; Free Periods</h2>
          <p className="tt-muted">
            Gaps of 15+ minutes between classes are automatically detected as food breaks. Click any break to view matching meals.
          </p>
        </div>
        <div className="tt-day-tabs" role="tablist" aria-label="Filter timetable by day">
          <button
            type="button"
            role="tab"
            aria-selected={selectedDay === "All"}
            className={`tt-tab${selectedDay === "All" ? " active" : ""}`}
            onClick={() => onSelectDay("All")}
          >
            All Week
          </button>
          {WEEK_DAYS.map((day) => (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={selectedDay === day}
              className={`tt-tab${selectedDay === day ? " active" : ""}`}
              onClick={() => onSelectDay(day)}
            >
              {day.slice(0, 3)}
            </button>
          ))}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="tt-empty">
          <p>No classes added yet.</p>
          <p className="tt-muted">
            Add at least two classes on the same day to automatically detect free periods between lectures.
          </p>
        </div>
      ) : (
        <div className="tt-week-grid">
          {daysToShow.map((day) => {
            const timeline = computeDayTimeline(day, entries);
            return (
              <article key={day} className="tt-day-column">
                <header className="tt-day-header">
                  <h3>{day}</h3>
                  <span className="tt-count-pill">
                    {timeline.filter((item) => item.type === "class").length} classes
                  </span>
                </header>

                {timeline.length === 0 ? (
                  <p className="tt-day-empty">No classes scheduled</p>
                ) : (
                  <ul className="tt-slot-list">
                    {timeline.map((slot) =>
                      slot.type === "class" ? (
                        <li key={slot.id} className="tt-slot tt-slot-class">
                          <div className="tt-slot-main">
                            <strong>{slot.subject}</strong>
                            <span className="tt-slot-time">
                              {slot.startTime} – {slot.endTime} ({slot.durationMinutes} min)
                            </span>
                          </div>
                          <button
                            type="button"
                            className="tt-remove-btn"
                            aria-label={`Remove ${slot.subject} on ${day}`}
                            onClick={() => onRemoveEntry(slot.id)}
                          >
                            Remove
                          </button>
                        </li>
                      ) : (
                        <li key={slot.id} className="tt-slot tt-slot-break-wrap">
                          <button
                            type="button"
                            className={`tt-slot-break${selectedBreakId === slot.id ? " active" : ""}`}
                            onClick={() => onSelectBreak(slot)}
                          >
                            <span className="tt-break-badge">{slot.category}</span>
                            <span className="tt-break-title">
                              {slot.label} · {slot.durationMinutes} min free
                            </span>
                            <span className="tt-slot-time">
                              {slot.startTime} – {slot.endTime} · View food picks →
                            </span>
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
