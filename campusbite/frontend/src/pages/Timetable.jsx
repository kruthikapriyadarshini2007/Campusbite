import { useCallback, useEffect, useMemo, useState } from "react";
import BreakSuggestion from "../components/BreakSuggestion.jsx";
import TimetableGrid from "../components/TimetableGrid.jsx";
import {
  getFoods,
  getRestaurants,
  getStoredSession,
  getTimetable,
  saveTimetable
} from "../services/api.js";
import {
  WEEK_DAYS,
  extractAllFreePeriods,
  getSampleCampusSchedule,
  validateScheduleEntry
} from "../utils/timetableUtils.js";
import "../styles/timetable.css";

const STORAGE_KEY = "campusbite_timetable_entries";

const FALLBACK_FOODS = [
  {
    _id: "fallback-food-1",
    name: "Idli Sambar Plate",
    cuisine: "South Indian",
    price: 45,
    dietaryType: "vegan",
    preparationTimeMins: 8,
    isAvailable: true,
    restaurant: { _id: "fallback-rest-1", name: "SRU Campus Canteen" }
  },
  {
    _id: "fallback-food-2",
    name: "Masala Dosa",
    cuisine: "South Indian",
    price: 60,
    dietaryType: "vegetarian",
    preparationTimeMins: 10,
    isAvailable: true,
    restaurant: { _id: "fallback-rest-1", name: "SRU Campus Canteen" }
  },
  {
    _id: "fallback-food-3",
    name: "Crispy Veg Roll",
    cuisine: "Fast Food",
    price: 85,
    dietaryType: "vegetarian",
    preparationTimeMins: 10,
    isAvailable: true,
    restaurant: { _id: "fallback-rest-2", name: "QuickWrap & Shakes" }
  },
  {
    _id: "fallback-food-4",
    name: "Veg Hakka Noodles",
    cuisine: "Chinese",
    price: 120,
    dietaryType: "vegan",
    preparationTimeMins: 15,
    isAvailable: true,
    restaurant: { _id: "fallback-rest-3", name: "Hanamkonda Spice Hub" }
  },
  {
    _id: "fallback-food-5",
    name: "Chicken Dum Biryani (Mini)",
    cuisine: "Biryani",
    price: 140,
    dietaryType: "non-vegetarian",
    preparationTimeMins: 18,
    isAvailable: true,
    restaurant: { _id: "fallback-rest-4", name: "Deccan Biryani Point" }
  }
];

const FALLBACK_RESTAURANTS = [
  {
    _id: "fallback-rest-1",
    name: "SRU Campus Canteen",
    cuisines: ["South Indian", "Snacks"],
    location: "Inside SR University Campus",
    rating: 4.2
  },
  {
    _id: "fallback-rest-2",
    name: "QuickWrap & Shakes",
    cuisines: ["Fast Food", "Beverages"],
    location: "Near Hostel Block",
    rating: 4.0
  },
  {
    _id: "fallback-rest-3",
    name: "Hanamkonda Spice Hub",
    cuisines: ["Chinese", "North Indian"],
    location: "0.4 km from SR University Gate",
    rating: 4.3
  },
  {
    _id: "fallback-rest-4",
    name: "Deccan Biryani Point",
    cuisines: ["Biryani", "North Indian"],
    location: "0.8 km from SR University",
    rating: 4.4
  }
];

function loadLocalEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Timetable() {
  const [entries, setEntries] = useState(() => loadLocalEntries());
  const [selectedDay, setSelectedDay] = useState("All");
  const [selectedBreak, setSelectedBreak] = useState(null);

  const [form, setForm] = useState({
    day: "Monday",
    subject: "",
    startTime: "09:00",
    endTime: "10:30"
  });
  const [formError, setFormError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [foods, setFoods] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [dataSource, setDataSource] = useState("api");
  const [isLoadingFood, setIsLoadingFood] = useState(true);
  const [foodError, setFoodError] = useState("");

  const freePeriods = useMemo(() => extractAllFreePeriods(entries), [entries]);

  const longestBreak = useMemo(() => {
    if (freePeriods.length === 0) return 0;
    return Math.max(...freePeriods.map((b) => b.durationMinutes));
  }, [freePeriods]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota issues in restricted browsers
    }
  }, [entries]);

  useEffect(() => {
    if (freePeriods.length === 0) {
      setSelectedBreak(null);
      return;
    }
    if (!selectedBreak || !freePeriods.some((b) => b.id === selectedBreak.id)) {
      setSelectedBreak(freePeriods[0]);
    }
  }, [freePeriods, selectedBreak]);

  const loadDiscoveryOptions = useCallback(async () => {
    setIsLoadingFood(true);
    setFoodError("");
    try {
      const [foodData, restData] = await Promise.all([
        getFoods({ limit: 50 }),
        getRestaurants()
      ]);
      const apiFoods = Array.isArray(foodData?.foods) ? foodData.foods : [];
      const apiRestaurants = Array.isArray(restData?.restaurants)
        ? restData.restaurants
        : [];
      setFoods(apiFoods);
      setRestaurants(apiRestaurants);
      setDataSource("api");
    } catch (error) {
      setFoods(FALLBACK_FOODS);
      setRestaurants(FALLBACK_RESTAURANTS);
      setDataSource("demo");
      setFoodError(
        `${error.message} Showing fallback demo campus options until the backend /api/food endpoint is running.`
      );
    } finally {
      setIsLoadingFood(false);
    }
  }, []);

  useEffect(() => {
    loadDiscoveryOptions();
  }, [loadDiscoveryOptions]);

  useEffect(() => {
    const session = getStoredSession();
    if (!session?.token) return;

    let active = true;
    getTimetable()
      .then((data) => {
        if (!active) return;
        const remoteEntries = data?.timetable?.entries || data?.entries;
        if (Array.isArray(remoteEntries) && remoteEntries.length > 0) {
          setEntries(remoteEntries);
          setSyncMessage("Loaded saved timetable from backend.");
        }
      })
      .catch(() => {
        // Endpoint may not be mounted yet on Member 2's server; keep local entries.
      });

    return () => {
      active = false;
    };
  }, []);

  function handleAddClass(event) {
    event.preventDefault();
    setFormError("");
    setSyncMessage("");

    const validationError = validateScheduleEntry(form, entries);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const newEntry = {
      id: `${form.day}-${form.startTime}-${Date.now()}`,
      day: form.day,
      subject: form.subject.trim(),
      startTime: form.startTime,
      endTime: form.endTime
    };

    setEntries((prev) => [...prev, newEntry]);
    setForm((prev) => ({ ...prev, subject: "" }));
  }

  function handleRemoveEntry(entryId) {
    setEntries((prev) => prev.filter((item) => item.id !== entryId));
    setSyncMessage("");
  }

  function handleLoadSample() {
    setEntries(getSampleCampusSchedule());
    setFormError("");
    setSyncMessage("Loaded sample weekly timetable. Free breaks are highlighted below.");
  }

  function handleClearAll() {
    setEntries([]);
    setSelectedBreak(null);
    setFormError("");
    setSyncMessage("Timetable cleared.");
  }

  async function handleSaveTimetable() {
    setIsSaving(true);
    setFormError("");
    setSyncMessage("");

    const payload = entries.map(({ day, subject, startTime, endTime }) => ({
      day,
      subject,
      startTime,
      endTime
    }));

    try {
      await saveTimetable(payload);
      setSyncMessage("Timetable saved to CampusBite backend.");
    } catch (error) {
      setSyncMessage(
        `Saved locally in browser (${error.message}). Backend sync will activate once PUT /api/timetable is live.`
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="tt-page">
      <header className="tt-hero">
        <div>
          <span className="tt-eyebrow">DEVELOPER 3 · TIMETABLE BITES</span>
          <h1>Timetable &amp; Break Food Finder</h1>
          <p className="tt-muted">
            Enter your weekly class schedule to detect free periods and discover quick, affordable campus meals that fit your break.
          </p>
        </div>

        <div className="tt-hero-actions">
          <button
            type="button"
            className="tt-btn tt-btn-secondary"
            onClick={handleLoadSample}
          >
            Load Sample Schedule
          </button>
          <button
            type="button"
            className="tt-btn tt-btn-secondary"
            onClick={handleClearAll}
            disabled={entries.length === 0}
          >
            Clear All
          </button>
          <button
            type="button"
            className="tt-btn tt-btn-primary"
            onClick={handleSaveTimetable}
            disabled={isSaving}
          >
            {isSaving ? "Saving..." : "Save Timetable"}
          </button>
        </div>
      </header>

      <section className="tt-stats-row" aria-label="Timetable summary">
        <div className="tt-stat-box">
          <span className="tt-stat-label">Scheduled Classes</span>
          <strong className="tt-stat-value">{entries.length}</strong>
        </div>
        <div className="tt-stat-box">
          <span className="tt-stat-label">Detected Free Breaks</span>
          <strong className="tt-stat-value">{freePeriods.length}</strong>
        </div>
        <div className="tt-stat-box">
          <span className="tt-stat-label">Longest Break</span>
          <strong className="tt-stat-value">{longestBreak} min</strong>
        </div>
        <div className="tt-stat-box">
          <span className="tt-stat-label">Food Feed</span>
          <strong className="tt-stat-value">
            {dataSource === "api" ? "Live API" : "Demo"}
          </strong>
        </div>
      </section>

      <div className="tt-stack">
        <section className="tt-card" aria-labelledby="tt-entry-heading">
          <div className="tt-card-header">
            <div>
              <h2 id="tt-entry-heading">Add Class to Weekly Schedule</h2>
              <p className="tt-muted">
                Add classes for each day. Gaps of 15+ minutes between lectures become food break windows.
              </p>
            </div>
          </div>

          <form className="tt-form-grid" onSubmit={handleAddClass}>
            <label className="tt-field">
              <span>Day</span>
              <select
                value={form.day}
                onChange={(e) => setForm((prev) => ({ ...prev, day: e.target.value }))}
              >
                {WEEK_DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </label>

            <label className="tt-field">
              <span>Subject / Course</span>
              <input
                type="text"
                placeholder="e.g. Data Structures"
                value={form.subject}
                onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
              />
            </label>

            <label className="tt-field">
              <span>Start Time</span>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm((prev) => ({ ...prev, startTime: e.target.value }))}
              />
            </label>

            <label className="tt-field">
              <span>End Time</span>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm((prev) => ({ ...prev, endTime: e.target.value }))}
              />
            </label>

            <button type="submit" className="tt-btn tt-btn-primary">
              + Add Class
            </button>
          </form>

          {formError && (
            <div className="tt-alert tt-alert-error" role="alert">
              {formError}
            </div>
          )}
          {syncMessage && (
            <div className="tt-alert tt-alert-ok" role="status">
              {syncMessage}
            </div>
          )}
        </section>

        <TimetableGrid
          entries={entries}
          selectedDay={selectedDay}
          selectedBreakId={selectedBreak?.id}
          onSelectDay={setSelectedDay}
          onSelectBreak={setSelectedBreak}
          onRemoveEntry={handleRemoveEntry}
        />

        <BreakSuggestion
          breaks={freePeriods}
          selectedBreak={selectedBreak}
          onSelectBreak={setSelectedBreak}
          foods={foods}
          restaurants={restaurants}
          dataSource={dataSource}
          isLoading={isLoadingFood}
          errorMessage={foodError}
          onRetry={loadDiscoveryOptions}
        />
      </div>
    </main>
  );
}
