import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import GroupBudget from "../components/GroupBudget.jsx";
import GroupMealSuggestions from "../components/GroupMealSuggestions.jsx";
import GroupMemberCard from "../components/GroupMemberCard.jsx";
import {
  createGroup,
  getGroupSuggestions,
  getMyGroups,
  getStoredSession,
  joinGroup,
  updateGroupPreferences
} from "../services/api.js";
import "../styles/groupbite.css";

export default function GroupBite() {
  const [session, setSession] = useState(() => getStoredSession());
  const isAuthenticated = Boolean(session?.token);
  const currentStudentId = session?.student?._id || null;

  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [suggestionsData, setSuggestionsData] = useState(null);

  const [isLoadingGroups, setIsLoadingGroups] = useState(isAuthenticated);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdatingPref, setIsUpdatingPref] = useState(false);

  const [bannerMessage, setBannerMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [groupsError, setGroupsError] = useState("");
  const [suggestionsError, setSuggestionsError] = useState("");
  const [copiedCode, setCopiedCode] = useState("");
  const suggestionsRequestIdRef = useRef(0);
  const lastStudentIdRef = useRef(currentStudentId);

  const [createForm, setCreateForm] = useState({
    name: "",
    campus: session?.student?.campus || "SR University",
    mealTime: "13:15 Lunch Break",
    budget: String(session?.student?.usualBudget ?? 150),
    dietaryPreference: session?.student?.dietaryPreference || "no-preference",
    preferredCuisines: (session?.student?.preferredCuisines || ["Chinese", "South Indian"]).join(", ")
  });

  const [joinForm, setJoinForm] = useState({
    inviteCode: "",
    budget: String(session?.student?.usualBudget ?? 150),
    dietaryPreference: session?.student?.dietaryPreference || "no-preference",
    preferredCuisines: (session?.student?.preferredCuisines || ["Chinese"]).join(", ")
  });

  const selectedGroup = useMemo(
    () => groups.find((g) => g._id === selectedGroupId) || groups[0] || null,
    [groups, selectedGroupId]
  );

  const currentPreference = useMemo(() => {
    if (!selectedGroup || !currentStudentId) return null;
    return (
      (selectedGroup.memberPreferences || []).find(
        (pref) => String(pref.student?._id || pref.student) === String(currentStudentId)
      ) || null
    );
  }, [selectedGroup, currentStudentId]);

  const loadSuggestionsForGroup = useCallback(async (group) => {
    const requestId = ++suggestionsRequestIdRef.current;

    if (!group || !isAuthenticated) {
      setSuggestionsData(null);
      setSuggestionsError("");
      setIsLoadingSuggestions(false);
      return;
    }

    setIsLoadingSuggestions(true);
    setSuggestionsError("");
    try {
      const data = await getGroupSuggestions(group._id);
      if (requestId !== suggestionsRequestIdRef.current) return;
      setSuggestionsData(data);
    } catch (error) {
      if (requestId !== suggestionsRequestIdRef.current) return;
      setSuggestionsError(error.message || "Could not load group meal suggestions.");
      setSuggestionsData(null);
    } finally {
      if (requestId === suggestionsRequestIdRef.current) {
        setIsLoadingSuggestions(false);
      }
    }
  }, [isAuthenticated]);

  const loadGroups = useCallback(async () => {
    if (!isAuthenticated) {
      suggestionsRequestIdRef.current += 1;
      setGroups([]);
      setSelectedGroupId("");
      setSuggestionsData(null);
      setGroupsError("");
      setSuggestionsError("");
      setErrorMessage("");
      setBannerMessage("");
      setIsLoadingGroups(false);
      return;
    }

    setIsLoadingGroups(true);
    setGroupsError("");
    setErrorMessage("");

    try {
      const data = await getMyGroups();
      const fetched = Array.isArray(data?.groups) ? data.groups : [];
      setGroups(fetched);
      if (fetched.length > 0) {
        setSelectedGroupId((prev) =>
          fetched.some((g) => g._id === prev) ? prev : fetched[0]._id
        );
      } else {
        setSelectedGroupId("");
        setSuggestionsData(null);
      }
    } catch (error) {
      setGroups([]);
      setSelectedGroupId("");
      setSuggestionsData(null);
      setGroupsError(error.message || "Could not load your food groups.");
    } finally {
      setIsLoadingGroups(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    function syncAuth() {
      const nextSession = getStoredSession();
      const nextStudentId = nextSession?.student?._id || null;
      setSession(nextSession);

      if (nextSession?.student && nextStudentId !== lastStudentIdRef.current) {
        const student = nextSession.student;
        setCreateForm((prev) => ({
          ...prev,
          campus: student.campus || prev.campus || "SR University",
          budget: String(student.usualBudget ?? 150),
          dietaryPreference: student.dietaryPreference || "no-preference",
          preferredCuisines: (student.preferredCuisines || ["Chinese", "South Indian"]).join(", ")
        }));
        setJoinForm((prev) => ({
          ...prev,
          budget: String(student.usualBudget ?? 150),
          dietaryPreference: student.dietaryPreference || "no-preference",
          preferredCuisines: (student.preferredCuisines || ["Chinese"]).join(", ")
        }));
      }

      lastStudentIdRef.current = nextStudentId;
    }

    window.addEventListener("campusbite-auth-change", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("campusbite-auth-change", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    if (selectedGroup && isAuthenticated) {
      loadSuggestionsForGroup(selectedGroup);
    }
  }, [selectedGroup, isAuthenticated, loadSuggestionsForGroup]);

  function handleSelectGroup(groupId) {
    setSelectedGroupId(groupId);
    setErrorMessage("");
    setSuggestionsError("");
    setBannerMessage("");
  }

  async function handleCreateGroup(event) {
    event.preventDefault();
    setErrorMessage("");
    setBannerMessage("");

    if (!isAuthenticated) {
      setErrorMessage("Please sign in to create a food group.");
      return;
    }
    if (!createForm.name.trim()) {
      setErrorMessage("Please enter a group name.");
      return;
    }

    if (String(createForm.budget).trim() === "") {
      setErrorMessage("Please enter a valid non-negative budget.");
      return;
    }

    const parsedBudget = Number(createForm.budget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      setErrorMessage("Please enter a valid non-negative budget.");
      return;
    }

    const cuisines = createForm.preferredCuisines
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const data = await createGroup({
        name: createForm.name.trim(),
        campus: createForm.campus.trim(),
        mealTime: createForm.mealTime.trim(),
        budget: parsedBudget,
        dietaryPreference: createForm.dietaryPreference,
        preferredCuisines: cuisines
      });
      const created = {
        ...data.group,
        budgetSummary: data.budgetSummary || data.group?.budgetSummary
      };
      setGroups((prev) => [created, ...prev]);
      setSelectedGroupId(created._id);
      setCreateForm((prev) => ({ ...prev, name: "" }));
      setBannerMessage(`Group "${created.name}" created! Share invite code ${created.inviteCode}.`);
    } catch (error) {
      setErrorMessage(error.message || "Could not create food group.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleJoinGroup(event) {
    event.preventDefault();
    setErrorMessage("");
    setBannerMessage("");

    if (!isAuthenticated) {
      setErrorMessage("Please sign in to join a food group.");
      return;
    }

    const code = joinForm.inviteCode.trim().toUpperCase();
    if (!code) {
      setErrorMessage("Please enter a group invite code.");
      return;
    }

    if (String(joinForm.budget).trim() === "") {
      setErrorMessage("Please enter a valid non-negative budget.");
      return;
    }

    const parsedBudget = Number(joinForm.budget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      setErrorMessage("Please enter a valid non-negative budget.");
      return;
    }

    const cuisines = joinForm.preferredCuisines
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const data = await joinGroup({
        inviteCode: code,
        budget: parsedBudget,
        dietaryPreference: joinForm.dietaryPreference,
        preferredCuisines: cuisines
      });
      const joined = {
        ...data.group,
        budgetSummary: data.budgetSummary || data.group?.budgetSummary
      };
      setGroups((prev) => {
        const exists = prev.some((g) => g._id === joined._id);
        return exists ? prev.map((g) => (g._id === joined._id ? joined : g)) : [joined, ...prev];
      });
      setSelectedGroupId(joined._id);
      setJoinForm((prev) => ({ ...prev, inviteCode: "" }));
      setBannerMessage(`Joined "${joined.name}"!`);
    } catch (error) {
      setErrorMessage(error.message || "Could not join group.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdatePreference(payload) {
    if (!selectedGroup || !isAuthenticated) return;
    setErrorMessage("");
    setBannerMessage("");

    setIsUpdatingPref(true);
    try {
      const data = await updateGroupPreferences(selectedGroup._id, payload);
      const updated = {
        ...data.group,
        budgetSummary: data.budgetSummary || data.group?.budgetSummary
      };
      setGroups((prev) => prev.map((g) => (g._id === updated._id ? updated : g)));
      setBannerMessage("Updated your group budget & preferences!");
    } catch (error) {
      setErrorMessage(error.message || "Could not update preferences.");
    } finally {
      setIsUpdatingPref(false);
    }
  }

  async function handleCopyInvite(code) {
    if (!code) return;
    if (!navigator.clipboard?.writeText) {
      setErrorMessage("Clipboard is not available. Please copy the invite code manually.");
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(""), 2000);
    } catch {
      setErrorMessage("Could not copy invite code. Please copy it manually.");
    }
  }

  const statusPill = !isAuthenticated
    ? { className: "demo", label: "Sign In Required" }
    : isLoadingGroups
      ? { className: "loading", label: "Loading..." }
      : groupsError
        ? { className: "error", label: "API Error" }
        : { className: "live", label: "Live GroupBite API" };

  return (
    <main className="gb-page">
      <header className="gb-hero">
        <div>
          <span className="gb-eyebrow">DEVELOPER 3 · GROUPBITE</span>
          <h1>GroupBite Meal Coordinator</h1>
          <p className="gb-muted">
            Create or join campus food groups, pool individual budgets together, and find restaurant combos everyone can enjoy.
          </p>
        </div>
        <span className={`gb-source-pill ${statusPill.className}`}>
          {statusPill.label}
        </span>
      </header>

      {!isAuthenticated ? (
        <section className="gb-card" aria-labelledby="gb-auth-prompt">
          <h2 id="gb-auth-prompt">Sign in to coordinate group meals</h2>
          <p className="gb-muted">
            GroupBite stores your food groups, invite codes, and individual budgets in your student account. Sign in or create an account to create a group or join friends using an invite code.
          </p>
          <div className="gb-auth-actions">
            <Link
              to="/login"
              state={{ from: "/groupbite" }}
              className="gb-btn gb-btn-primary"
            >
              Log In
            </Link>
            <Link to="/signup" className="gb-btn gb-btn-secondary">
              Create Student Account
            </Link>
          </div>
        </section>
      ) : (
        <>
          {bannerMessage && (
            <div className="gb-alert gb-alert-ok" role="status">
              {bannerMessage}
            </div>
          )}

          {errorMessage && (
            <div className="gb-alert gb-alert-error" role="alert">
              {errorMessage}
            </div>
          )}

          {groupsError && (
            <div className="gb-alert gb-alert-error" role="alert">
              <span>{groupsError}</span>{" "}
              <button
                type="button"
                className="gb-btn gb-btn-secondary"
                onClick={loadGroups}
                disabled={isLoadingGroups}
              >
                Retry
              </button>
            </div>
          )}

          <div className="gb-stack">
            <div className="gb-forms-row">
              <section className="gb-card" aria-labelledby="gb-create-heading">
                <div className="gb-card-header">
                  <div>
                    <h2 id="gb-create-heading">Create a Food Group</h2>
                    <p className="gb-muted">Start a meal plan and share the invite code with friends.</p>
                  </div>
                </div>

                <form onSubmit={handleCreateGroup}>
                  <div className="gb-form-grid">
                    <label className="gb-field">
                      <span>Group Name</span>
                      <input
                        type="text"
                        placeholder="e.g. Hostel Block Dinner"
                        value={createForm.name}
                        onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                      />
                    </label>

                    <label className="gb-field">
                      <span>Campus</span>
                      <input
                        type="text"
                        value={createForm.campus}
                        onChange={(e) => setCreateForm((p) => ({ ...p, campus: e.target.value }))}
                      />
                    </label>

                    <label className="gb-field">
                      <span>Meal / Break Time</span>
                      <input
                        type="text"
                        placeholder="e.g. 13:15 Lunch Break"
                        value={createForm.mealTime}
                        onChange={(e) => setCreateForm((p) => ({ ...p, mealTime: e.target.value }))}
                      />
                    </label>

                    <label className="gb-field">
                      <span>Your Budget (₹)</span>
                      <input
                        type="number"
                        min="0"
                        value={createForm.budget}
                        onChange={(e) => setCreateForm((p) => ({ ...p, budget: e.target.value }))}
                      />
                    </label>

                    <label className="gb-field">
                      <span>Your Diet</span>
                      <select
                        value={createForm.dietaryPreference}
                        onChange={(e) =>
                          setCreateForm((p) => ({ ...p, dietaryPreference: e.target.value }))
                        }
                      >
                        <option value="no-preference">No Preference</option>
                        <option value="vegetarian">Vegetarian</option>
                        <option value="vegan">Vegan</option>
                        <option value="non-vegetarian">Non-Vegetarian</option>
                      </select>
                    </label>

                    <label className="gb-field">
                      <span>Preferred Cuisines</span>
                      <input
                        type="text"
                        placeholder="Chinese, Biryani"
                        value={createForm.preferredCuisines}
                        onChange={(e) =>
                          setCreateForm((p) => ({ ...p, preferredCuisines: e.target.value }))
                        }
                      />
                    </label>
                  </div>

                  <div className="gb-form-actions">
                    <button type="submit" className="gb-btn gb-btn-primary" disabled={isSubmitting}>
                      {isSubmitting ? "Creating..." : "Create Food Group"}
                    </button>
                  </div>
                </form>
              </section>

              <section className="gb-card" aria-labelledby="gb-join-heading">
                <div className="gb-card-header">
                  <div>
                    <h2 id="gb-join-heading">Join an Existing Group</h2>
                    <p className="gb-muted">Enter your friend’s invite code and your meal budget.</p>
                  </div>
                </div>

                <form onSubmit={handleJoinGroup}>
                  <div className="gb-join-grid">
                    <label className="gb-field">
                      <span>Invite Code</span>
                      <input
                        type="text"
                        placeholder="e.g. 7X4K9M"
                        value={joinForm.inviteCode}
                        onChange={(e) => setJoinForm((p) => ({ ...p, inviteCode: e.target.value }))}
                      />
                    </label>

                    <label className="gb-field">
                      <span>Your Budget (₹)</span>
                      <input
                        type="number"
                        min="0"
                        value={joinForm.budget}
                        onChange={(e) => setJoinForm((p) => ({ ...p, budget: e.target.value }))}
                      />
                    </label>

                    <label className="gb-field">
                      <span>Your Dietary Preference</span>
                      <select
                        value={joinForm.dietaryPreference}
                        onChange={(e) =>
                          setJoinForm((p) => ({ ...p, dietaryPreference: e.target.value }))
                        }
                      >
                        <option value="no-preference">No Preference</option>
                        <option value="vegetarian">Vegetarian</option>
                        <option value="vegan">Vegan</option>
                        <option value="non-vegetarian">Non-Vegetarian</option>
                      </select>
                    </label>

                    <label className="gb-field">
                      <span>Your Preferred Cuisines</span>
                      <input
                        type="text"
                        placeholder="Chinese, South Indian"
                        value={joinForm.preferredCuisines}
                        onChange={(e) =>
                          setJoinForm((p) => ({ ...p, preferredCuisines: e.target.value }))
                        }
                      />
                    </label>
                  </div>

                  <div className="gb-form-actions">
                    <button type="submit" className="gb-btn gb-btn-secondary" disabled={isSubmitting}>
                      {isSubmitting ? "Joining..." : "Join Group"}
                    </button>
                  </div>
                </form>
              </section>
            </div>

            <section className="gb-card" aria-labelledby="gb-groups-heading">
              <div className="gb-card-header">
                <div>
                  <h2 id="gb-groups-heading">Your Food Groups ({groups.length})</h2>
                  <p className="gb-muted">Select a group to view member budgets, preferences, and meal combos.</p>
                </div>
                <button
                  type="button"
                  className="gb-btn gb-btn-secondary"
                  onClick={loadGroups}
                  disabled={isLoadingGroups}
                >
                  {isLoadingGroups ? "Refreshing..." : "Refresh Groups"}
                </button>
              </div>

              {isLoadingGroups ? (
                <p className="gb-muted">Loading your groups...</p>
              ) : groupsError ? (
                <p className="gb-muted">
                  Could not load your groups. Click Retry above to try again.
                </p>
              ) : groups.length === 0 ? (
                <p className="gb-muted">
                  You haven’t joined any groups yet. Create a new group or join one with an invite code above.
                </p>
              ) : (
                <div className="gb-group-selector">
                  {groups.map((group) => {
                    const isSelected = selectedGroup?._id === group._id;
                    const count = group.budgetSummary?.memberCount ?? group.members?.length ?? 0;
                    const total = group.budgetSummary?.combinedBudget ?? group.combinedBudget ?? 0;
                    return (
                      <button
                        key={group._id}
                        type="button"
                        className={`gb-group-tab${isSelected ? " active" : ""}`}
                        onClick={() => handleSelectGroup(group._id)}
                      >
                        <div className="gb-group-tab-top">
                          <strong>{group.name}</strong>
                          <span className="gb-invite-chip">{group.inviteCode}</span>
                        </div>
                        <span className="gb-muted gb-small">
                          {group.campus} · {group.mealTime || "Flexible time"}
                        </span>
                        <span className="gb-small">
                          <strong>{count} members</strong> · Combined <strong>₹{total}</strong>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedGroup && (
              <>
                <section className="gb-card">
                  <div className="gb-card-header">
                    <div>
                      <h2>{selectedGroup.name}</h2>
                      <p className="gb-muted">
                        {selectedGroup.campus} · {selectedGroup.mealTime || "Meal time not set"} · Status: {selectedGroup.status}
                      </p>
                    </div>
                    <div className="gb-invite-banner">
                      <span className="gb-muted gb-small">Invite Code:</span>
                      <span className="gb-invite-chip">{selectedGroup.inviteCode}</span>
                      <button
                        type="button"
                        className="gb-btn gb-btn-secondary"
                        onClick={() => handleCopyInvite(selectedGroup.inviteCode)}
                      >
                        {copiedCode === selectedGroup.inviteCode ? "Copied!" : "Copy Code"}
                      </button>
                    </div>
                  </div>

                  <div className="gb-members-grid">
                    {(selectedGroup.memberPreferences || []).map((pref, idx) => (
                      <GroupMemberCard
                        key={pref.student?._id || pref.student || idx}
                        preference={pref}
                        createdById={selectedGroup.createdBy?._id || selectedGroup.createdBy}
                        currentStudentId={currentStudentId}
                      />
                    ))}
                  </div>
                </section>

                <GroupBudget
                  group={selectedGroup}
                  budgetSummary={suggestionsData?.budgetSummary || selectedGroup.budgetSummary}
                  sharedDietaryFilter={suggestionsData?.sharedDietaryFilter}
                  preferredCuisinesSummary={suggestionsData?.preferredCuisines || []}
                  currentPreference={currentPreference}
                  isUpdating={isUpdatingPref}
                  onUpdatePreference={handleUpdatePreference}
                />

                <GroupMealSuggestions
                  suggestionsData={suggestionsData}
                  combinedBudget={
                    suggestionsData?.budgetSummary?.combinedBudget ??
                    selectedGroup.budgetSummary?.combinedBudget ??
                    selectedGroup.combinedBudget ??
                    0
                  }
                  isLoading={isLoadingSuggestions}
                  errorMessage={suggestionsError}
                  onRefresh={() => loadSuggestionsForGroup(selectedGroup)}
                />
              </>
            )}
          </div>
        </>
      )}
    </main>
  );
}
