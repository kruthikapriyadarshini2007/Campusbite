export default function GroupMealSuggestions({
  suggestionsData,
  combinedBudget,
  isLoading,
  errorMessage,
  onRefresh
}) {
  const restaurantOptions = suggestionsData?.restaurantOptions || [];
  const sharedSuggestions = suggestionsData?.suggestions || [];
  const memberSuggestions = suggestionsData?.memberSuggestions || [];
  const note = suggestionsData?.note;

  return (
    <section className="gb-card" aria-labelledby="gb-suggestions-heading">
      <div className="gb-card-header">
        <div>
          <h2 id="gb-suggestions-heading">Meal Suggestions Within Group Budget (₹{combinedBudget})</h2>
          <p className="gb-muted">
            {note || "Matches dishes and single-restaurant group orders within your combined budget and shared dietary rules."}
          </p>
        </div>
        {onRefresh && (
          <button
            type="button"
            className="gb-btn gb-btn-secondary"
            onClick={onRefresh}
            disabled={isLoading}
          >
            {isLoading ? "Refreshing..." : "Refresh Suggestions"}
          </button>
        )}
      </div>

      {errorMessage && (
        <div className="gb-alert gb-alert-error" role="alert">
          <span>{errorMessage}</span>{" "}
          {onRefresh && (
            <button
              type="button"
              className="gb-btn gb-btn-secondary"
              onClick={onRefresh}
              disabled={isLoading}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <p className="gb-muted">Finding group-friendly meals and restaurant combos...</p>
      ) : errorMessage ? (
        <p className="gb-muted">
          Could not load group meal suggestions. Click Retry above to try again.
        </p>
      ) : (
        <div className="gb-suggestions-layout">
          <div>
            <h3 className="gb-subhead">
              Single-Restaurant Group Combos ({restaurantOptions.length})
            </h3>
            {restaurantOptions.length === 0 ? (
              <p className="gb-muted">
                No single-restaurant combo fits every member’s current budget and dietary filter yet. Try adjusting member budgets or preferences above.
              </p>
            ) : (
              <div className="gb-combo-list">
                {restaurantOptions.map((option) => (
                  <article
                    key={option.restaurant?._id || option.restaurant?.name}
                    className="gb-combo-card"
                  >
                    <div className="gb-combo-top">
                      <div>
                        <strong>{option.restaurant?.name || "Campus Restaurant"}</strong>
                        <p className="gb-muted gb-small">
                          {option.restaurant?.location || option.restaurant?.address || option.restaurant?.campus}
                        </p>
                      </div>
                      <div className="gb-combo-price">
                        <strong>₹{option.totalEstimatedCost}</strong>
                        {option.remainingBudget !== null && option.remainingBudget !== undefined && (
                          <span className="gb-save-note">₹{option.remainingBudget} left</span>
                        )}
                      </div>
                    </div>

                    <ul className="gb-picks-list">
                      {(option.memberPicks || []).map((pick) => (
                        <li key={`${pick.studentId}-${pick.recommendedFood?._id || pick.recommendedFood?.name}`}>
                          <span>{pick.studentName}:</span>
                          <strong>{pick.recommendedFood?.name}</strong>
                          <span>₹{pick.recommendedFood?.price}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="gb-subhead">
              Compatible Individual &amp; Shareable Dishes ({sharedSuggestions.length})
            </h3>
            {sharedSuggestions.length === 0 ? (
              <p className="gb-muted">No matching dishes found for this campus yet.</p>
            ) : (
              <ul className="gb-dish-list">
                {sharedSuggestions.map((entry, idx) => {
                  const food = entry.food || entry;
                  const matchedCount = Number(
                    entry.matchedMemberCuisineCount ?? entry.matchedMembers ?? 0
                  );
                  return (
                    <li key={food._id || `${food.name}-${idx}`} className="gb-dish-item">
                      <div className="gb-dish-top">
                        <strong>{food.name}</strong>
                        <span className="gb-price">₹{food.price}</span>
                      </div>
                      <div className="gb-dish-meta">
                        <span>{food.cuisine}</span>
                        <span>•</span>
                        <span>{food.restaurant?.name || "Campus Kitchen"}</span>
                        <span>•</span>
                        <span>{food.dietaryType}</span>
                        {entry.estimatedGroupCost !== undefined && (
                          <>
                            <span>•</span>
                            <span>Group est: ₹{entry.estimatedGroupCost}</span>
                          </>
                        )}
                        {matchedCount > 0 && (
                          <>
                            <span>•</span>
                            <span className="gb-match-tag">
                              Matches {matchedCount} preference{matchedCount > 1 ? "s" : ""}
                            </span>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {memberSuggestions.length > 0 && (
              <div className="gb-member-picks-wrap">
                <h3 className="gb-subhead">Top Pick Per Member</h3>
                <ul className="gb-mini-list">
                  {memberSuggestions.map((ms, i) => {
                    const topDish = ms.recommendations?.[0];
                    return (
                      <li key={ms.student?._id || i}>
                        <strong>{ms.student?.name || "Member"}</strong> (₹{ms.budget}):{" "}
                        {topDish ? `${topDish.name} (₹${topDish.price})` : "No exact dish match under budget"}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
