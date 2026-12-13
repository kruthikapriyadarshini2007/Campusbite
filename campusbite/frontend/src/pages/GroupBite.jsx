import { useCallback, useEffect, useMemo, useState } from "react";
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

const DEMO_GROUPS = [
  {
    _id: "demo-group-1",
    name: "CSE Block Lunch Squad",
    campus: "SR University",
    inviteCode: "SRU123",
    mealTime: "13:15 Lunch Break",
    status: "open",
    createdBy: "demo-student-1",
    members: ["demo-student-1", "demo-student-2", "demo-student-3"],
    combinedBudget: 430,
    budgetSummary: {
      memberCount: 3,
      membersWithBudget: 3,
      combinedBudget: 430,
      averageBudget: 143.33
    },
    memberPreferences: [
      {
        student: { _id: "demo-student-1", name: "Aarav", campus: "SR University" },
        budget: 150,
        dietaryPreference: "vegetarian",
        preferredCuisines: ["Chinese", "North Indian"],
        note: "Quick bowl preferred"
      },
      {
        student: { _id: "demo-student-2", name: "Priya", campus: "SR University" },
        budget: 130,
        dietaryPreference: "vegan",
        preferredCuisines: ["South Indian", "Chinese"],
        note: "No dairy"
      },
      {
        student: { _id: "demo-student-3", name: "Rohan", campus: "SR University" },
        budget: 150,
        dietaryPreference: "no-preference",
        preferredCuisines: ["Chinese", "Biryani"],
        note: "Sharing works"
      }
    ]
  }
];

function buildDemoSuggestions(group) {
  const prefs = group?.memberPreferences || [];
  const combinedBudget = prefs.reduce((sum, p) => sum + Number(p.budget || 0), 0);
  const memberCount = Math.max(prefs.length, 1);

  return {
    success: true,
    groupId: group._id,
    budgetSummary: {
      memberCount,
      membersWithBudget: prefs.filter((p) => Number(p.budget) > 0).length,
      combinedBudget,
      averageBudget: Math.round((combinedBudget / memberCount) * 100) / 100
    },
    sharedDietaryFilter: prefs.some((p) => p.dietaryPreference === "vegan")
      ? "vegan"
      : prefs.some((p) => p.dietaryPreference === "vegetarian")
        ? "vegetarian"
        : "no-preference",
    note: "Demo preview suggestions (sign in and start Member 2's backend for live database restaurant combos).",
    restaurantOptions: combinedBudget >= 350
      ? [
          {
            restaurant: {
              _id: "demo-rest-2",
              name: "Hanamkonda Spice Hub",
              location: "0.4 km from SR University Gate"
            },
            totalEstimatedCost: 370,
            remainingBudget: Math.max(0, combinedBudget - 370),
            memberPicks: prefs.map((p, idx) => ({
              studentId: p.student?._id || idx,
              studentName: p.student?.name || `Member ${idx + 1}`,
              recommendedFood:
                idx % 2 === 0
                  ? { _id: "d-food-1", name: "Veg Hakka Noodles", price: 120 }
                  : { _id: "d-food-2", name: "Veg Manchurian Bowl", price: 130 }
            }))
          }
        ]
      : [],
    suggestions: [
      {
        food: {
          _id: "d-food-1",
          name: "Veg Hakka Noodles",
          cuisine: "Chinese",
          price: 120,
          dietaryType: "vegan",
          restaurant: { name: "Hanamkonda Spice Hub" }
        },
        matchedMembers: prefs.length
      },
      {
        food: {
          _id: "d-food-3",
          name: "Idli Sambar Plate",
          cuisine: "South Indian",
          price: 45,
          dietaryType: "vegan",
          restaurant: { name: "SRU Campus Canteen" }
        },
        matchedMembers: Math.max(1, prefs.length - 1)
      }
    ],
    memberSuggestions: []
  };
}

export default function GroupBite() {
  const session = getStoredSession();
  const currentStudentId = session?.student?._id || "demo-student-1";

  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [suggestionsData, setSuggestionsData] = useState(null);
  const [dataSource, setDataSource] = useState("api");

  const [isLoadingGroups, setIsLoadingGroups] = useState(true);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdatingPref, setIsUpdatingPref] = useState(false);

  const [bannerMessage, setBannerMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [copiedCode, setCopiedCode] = useState("");

  const [createForm, setCreateForm] = useState({
    name: "",
    campus: session?.student?.campus || "SR University",
    mealTime: "13:15 Lunch Break",
    budget: "150",
    dietaryPreference: session?.student?.dietaryPreference || "no-preference",
    preferredCuisines: "Chinese, South Indian"
  });

  const [joinForm, setJoinForm] = useState({
    inviteCode: "",
    budget: "150",
    dietaryPreference: session?.student?.dietaryPreference || "no-preference",
    preferredCuisines: "Chinese"
  });

  const selectedGroup = useMemo(
    () => groups.find((g) => g._id === selectedGroupId) || groups[0] || null,
    [groups, selectedGroupId]
  );

  const currentPreference = useMemo(() => {
    if (!selectedGroup) return null;
    return (selectedGroup.memberPreferences || []).find(
      (pref) => String(pref.student?._id || pref.student) === String(currentStudentId)
    ) || null;
  }, [selectedGroup, currentStudentId]);

  const loadSuggestionsForGroup = useCallback(async (group, mode) => {
    if (!group) {
      setSuggestionsData(null);
      return;
    }
    if (mode === "demo") {
      setSuggestionsData(buildDemoSuggestions(group));
      return;
    }

    setIsLoadingSuggestions(true);
    try {
      const data = await getGroupSuggestions(group._id);
      setSuggestionsData(data);
    } catch (error) {
      setErrorMessage(error.message);
      setSuggestionsData(null);
    } finally {
      setIsLoadingSuggestions(false);
    }
  }, []);

  const loadGroups = useCallback(async () => {
    setIsLoadingGroups(true);
    setErrorMessage("");

    if (!session?.token) {
      setGroups(DEMO_GROUPS);
      setSelectedGroupId(DEMO_GROUPS[0]._id);
      setDataSource("demo");
      setBannerMessage(
        "Demo Preview Mode: Sign in as a student and run Member 2's backend to create, join, and sync real MongoDB food groups."
      );
      setSuggestionsData(buildDemoSuggestions(DEMO_GROUPS[0]));
      setIsLoadingGroups(false);
      return;
    }

    try {
      const data = await getMyGroups();
      const fetched = Array.isArray(data?.groups) ? data.groups : [];
      setGroups(fetched);
      setDataSource("api");
      setBannerMessage("");
      if (fetched.length > 0) {
        setSelectedGroupId((prev) =>
          fetched.some((g) => g._id === prev) ? prev : fetched[0]._id
        );
      }
    } catch (error) {
      setGroups(DEMO_GROUPS);
      setSelectedGroupId(DEMO_GROUPS[0]._id);
      setDataSource("demo");
      setBannerMessage(
        `Fallback Demo Preview (${error.message}). Live GroupBite sync activates once Member 2's /api/groups backend is running.`
      );
      setSuggestionsData(buildDemoSuggestions(DEMO_GROUPS[0]));
    } finally {
      setIsLoadingGroups(false);
    }
  }, [session?.token]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    if (selectedGroup) {
      loadSuggestionsForGroup(selectedGroup, dataSource);
    }
  }, [selectedGroup, dataSource, loadSuggestionsForGroup]);

  async function handleCreateGroup(event) {
    event.preventDefault();
    setErrorMessage("");
    if (!createForm.name.trim()) {
      setErrorMessage("Please enter a group name.");
      return;
    }

    const cuisines = createForm.preferredCuisines
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (dataSource === "demo") {
      const newDemoGroup = {
        _id: `demo-group-${Date.now()}`,
        name: createForm.name.trim(),
        campus: createForm.campus.trim() || "SR University",
        inviteCode: `CB${Math.floor(1000 + Math.random() * 9000)}`,
        mealTime: createForm.mealTime.trim(),
        status: "open",
        createdBy: currentStudentId,
        members: [currentStudentId],
        combinedBudget: Number(createForm.budget) || 0,
        budgetSummary: {
          memberCount: 1,
          membersWithBudget: 1,
          combinedBudget: Number(createForm.budget) || 0,
          averageBudget: Number(createForm.budget) || 0
        },
        memberPreferences: [
          {
            student: {
              _id: currentStudentId,
              name: session?.student?.name || "You (Demo)",
              campus: createForm.campus.trim() || "SR University"
            },
            budget: Number(createForm.budget) || 0,
            dietaryPreference: createForm.dietaryPreference,
            preferredCuisines: cuisines,
            note: ""
          }
        ]
      };
      setGroups((prev) => [newDemoGroup, ...prev]);
      setSelectedGroupId(newDemoGroup._id);
      setCreateForm((prev) => ({ ...prev, name: "" }));
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await createGroup({
        name: createForm.name.trim(),
        campus: createForm.campus.trim(),
        mealTime: createForm.mealTime.trim(),
        budget: Number(createForm.budget) || 0,
        dietaryPreference: createForm.dietaryPreference,
        preferredCuisines: cuisines
      });
      const created = data.group;
      setGroups((prev) => [created, ...prev]);
      setSelectedGroupId(created._id);
      setCreateForm((prev) => ({ ...prev, name: "" }));
      setBannerMessage(`Group "${created.name}" created! Share invite code ${created.inviteCode}.`);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleJoinGroup(event) {
    event.preventDefault();
    setErrorMessage("");
    const code = joinForm.inviteCode.trim().toUpperCase();
    if (!code) {
      setErrorMessage("Please enter a group invite code.");
      return;
    }

    const cuisines = joinForm.preferredCuisines
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (dataSource === "demo") {
      const match = groups.find((g) => g.inviteCode === code);
      if (!match) {
        setErrorMessage(`No demo group found with invite code "${code}". Try SRU123.`);
        return;
      }
      setSelectedGroupId(match._id);
      setJoinForm((prev) => ({ ...prev, inviteCode: "" }));
      setBannerMessage(`Opened demo group "${match.name}".`);
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await joinGroup({
        inviteCode: code,
        budget: Number(joinForm.budget) || 0,
        dietaryPreference: joinForm.dietaryPreference,
        preferredCuisines: cuisines
      });
      const joined = data.group;
      setGroups((prev) => {
        const exists = prev.some((g) => g._id === joined._id);
        return exists ? prev.map((g) => (g._id === joined._id ? joined : g)) : [joined, ...prev];
      });
      setSelectedGroupId(joined._id);
      setJoinForm((prev) => ({ ...prev, inviteCode: "" }));
      setBannerMessage(`Joined "${joined.name}"!`);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdatePreference(payload) {
    if (!selectedGroup) return;
    setErrorMessage("");

    if (dataSource === "demo") {
      setGroups((prev) =>
        prev.map((grp) => {
          if (grp._id !== selectedGroup._id) return grp;
          const updatedPrefs = (grp.memberPreferences || []).map((pref) =>
            String(pref.student?._id || pref.student) === String(currentStudentId)
              ? { ...pref, ...payload }
              : pref
          );
          const combined = updatedPrefs.reduce((sum, p) => sum + Number(p.budget || 0), 0);
          return {
            ...grp,
            memberPreferences: updatedPrefs,
            combinedBudget: combined,
            budgetSummary: {
              memberCount: updatedPrefs.length,
              membersWithBudget: updatedPrefs.filter((p) => Number(p.budget) > 0).length,
              combinedBudget: combined,
              averageBudget: Math.round((combined / Math.max(updatedPrefs.length, 1)) * 100) / 100
            }
          };
        })
      );
      setBannerMessage("Updated your demo budget & preferences.");
      return;
    }

    setIsUpdatingPref(true);
    try {
      const data = await updateGroupPreferences(selectedGroup._id, payload);
      const updated = { ...data.group, budgetSummary: data.budgetSummary };
      setGroups((prev) => prev.map((g) => (g._id === updated._id ? updated : g)));
      setBannerMessage("Updated your group budget & preferences!");
      loadSuggestionsForGroup(updated, "api");
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsUpdatingPref(false);
    }
  }

  function handleCopyInvite(code) {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(""), 2000);
  }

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
        <span className={`gb-source-pill ${dataSource === "api" ? "live" : "demo"}`}>
          {dataSource === "api" ? "Live GroupBite API" : "Demo Preview"}
        </span>
      </header>

      {bannerMessage && (
        <div className={`gb-alert ${dataSource === "api" ? "gb-alert-ok" : "gb-alert-warn"}`} role="status">
          {bannerMessage}
        </div>
      )}

      {errorMessage && (
        <div className="gb-alert gb-alert-error" role="alert">
          {errorMessage}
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
                    placeholder="e.g. SRU123"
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
          </div>

          {isLoadingGroups ? (
            <p className="gb-muted">Loading your groups...</p>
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
                    onClick={() => setSelectedGroupId(group._id)}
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
              errorMessage=""
              onRefresh={() => loadSuggestionsForGroup(selectedGroup, dataSource)}
            />
          </>
        )}
      </div>
    </main>
  );
}
