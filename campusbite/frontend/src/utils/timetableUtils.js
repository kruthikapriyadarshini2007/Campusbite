export const WEEK_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

export const MIN_BREAK_MINUTES = 15;

export function timeToMinutes(hhmm) {
  if (typeof hhmm !== "string" || !/^\d{2}:\d{2}$/.test(hhmm)) return NaN;
  const [hours, minutes] = hhmm.split(":").map(Number);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return NaN;
  return hours * 60 + minutes;
}

export function classifyBreak(startMinutes, durationMinutes) {
  let label = "Free Period";
  if (startMinutes < 11 * 60 + 30) label = "Morning Break";
  else if (startMinutes < 14 * 60 + 30) label = "Lunch Break";
  else if (startMinutes < 17 * 60) label = "Afternoon Break";
  else label = "Evening Break";

  let category = "Meal Break";
  if (durationMinutes < 25) category = "Quick Snack";
  else if (durationMinutes > 45) category = "Long Break";

  return { label, category };
}

export function validateScheduleEntry(candidate, existingEntries = []) {
  const day = candidate.day?.trim();
  const subject = candidate.subject?.trim();
  const startTime = candidate.startTime?.trim();
  const endTime = candidate.endTime?.trim();

  if (!WEEK_DAYS.includes(day)) {
    return "Please select a valid day (Monday–Saturday).";
  }
  if (!subject) {
    return "Please enter a subject or class name.";
  }

  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (!Number.isFinite(startMins) || !Number.isFinite(endMins)) {
    return "Please enter valid start and end times (HH:MM).";
  }
  if (endMins <= startMins) {
    return "End time must be later than start time.";
  }

  const overlaps = existingEntries.some((entry) => {
    if (entry.day !== day) return false;
    const eStart = timeToMinutes(entry.startTime);
    const eEnd = timeToMinutes(entry.endTime);
    return startMins < eEnd && endMins > eStart;
  });

  if (overlaps) {
    return `This slot overlaps with an existing class on ${day}.`;
  }

  return null;
}

/**
 * Builds an ordered timeline of scheduled classes and free gaps (>= MIN_BREAK_MINUTES)
 * for a single day.
 */
export function computeDayTimeline(day, entries = []) {
  const dayClasses = entries
    .filter((entry) => entry.day === day)
    .map((entry, idx) => ({
      ...entry,
      id: entry.id || `${day}-${entry.startTime}-${entry.endTime}-${idx}`,
      startMins: timeToMinutes(entry.startTime),
      endMins: timeToMinutes(entry.endTime)
    }))
    .filter((entry) => Number.isFinite(entry.startMins) && Number.isFinite(entry.endMins))
    .sort((a, b) => a.startMins - b.startMins);

  const timeline = [];
  for (let i = 0; i < dayClasses.length; i += 1) {
    const current = dayClasses[i];
    if (i > 0) {
      const prev = dayClasses[i - 1];
      const gap = current.startMins - prev.endMins;
      if (gap >= MIN_BREAK_MINUTES) {
        const { label, category } = classifyBreak(prev.endMins, gap);
        timeline.push({
          type: "break",
          id: `break-${day}-${prev.endTime}-${current.startTime}`,
          day,
          label,
          category,
          startTime: prev.endTime,
          endTime: current.startTime,
          durationMinutes: gap
        });
      }
    }

    timeline.push({
      type: "class",
      ...current,
      durationMinutes: current.endMins - current.startMins
    });
  }

  return timeline;
}

export function extractAllFreePeriods(entries = []) {
  return WEEK_DAYS.flatMap((day) =>
    computeDayTimeline(day, entries).filter((item) => item.type === "break")
  );
}

export function getSampleCampusSchedule() {
  return [
    { id: "sample-1", day: "Monday", subject: "Data Structures", startTime: "09:00", endTime: "10:30" },
    { id: "sample-2", day: "Monday", subject: "DBMS Lab", startTime: "11:00", endTime: "12:45" },
    { id: "sample-3", day: "Monday", subject: "Operating Systems", startTime: "13:30", endTime: "15:00" },
    { id: "sample-4", day: "Tuesday", subject: "Computer Networks", startTime: "09:30", endTime: "11:00" },
    { id: "sample-5", day: "Tuesday", subject: "Software Engineering", startTime: "11:20", endTime: "12:50" },
    { id: "sample-6", day: "Tuesday", subject: "AI Fundamentals", startTime: "14:00", endTime: "15:30" },
    { id: "sample-7", day: "Wednesday", subject: "Web Technologies", startTime: "09:00", endTime: "10:45" },
    { id: "sample-8", day: "Wednesday", subject: "Cloud Computing", startTime: "12:00", endTime: "13:15" },
    { id: "sample-9", day: "Thursday", subject: "Algorithms", startTime: "10:00", endTime: "11:30" },
    { id: "sample-10", day: "Thursday", subject: "Mini Project Review", startTime: "12:15", endTime: "14:00" },
    { id: "sample-11", day: "Friday", subject: "Machine Learning", startTime: "09:00", endTime: "10:30" },
    { id: "sample-12", day: "Friday", subject: "Campus Seminar", startTime: "11:00", endTime: "12:30" }
  ];
}
