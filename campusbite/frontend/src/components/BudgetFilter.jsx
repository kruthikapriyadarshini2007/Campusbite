const DEFAULT_PRESETS = [
  { label: "Any Price", value: "" },
  { label: "Under ₹100", value: "100" },
  { label: "Under ₹150", value: "150" },
  { label: "Under ₹200", value: "200" },
  { label: "Under ₹250", value: "250" }
];

export default function BudgetFilter({
  maxPrice,
  onMaxPriceChange,
  presets = DEFAULT_PRESETS,
  label = "Maximum Budget (₹)"
}) {
  return (
    <div className="cb-budget-filter">
      <div className="cb-budget-filter-top">
        <label className="cb-label" htmlFor="cb-max-budget-input">
          {label}
        </label>
        <div className="cb-budget-input-group">
          <span className="cb-rupee-prefix" aria-hidden="true">₹</span>
          <input
            id="cb-max-budget-input"
            type="number"
            min="0"
            step="10"
            className="cb-input cb-budget-number-input"
            placeholder="e.g. 150"
            value={maxPrice}
            onChange={(event) => onMaxPriceChange(event.target.value)}
          />
          {maxPrice !== "" && (
            <button
              type="button"
              className="cb-btn cb-btn-secondary cb-btn-sm"
              onClick={() => onMaxPriceChange("")}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="cb-choice-grid" role="group" aria-label="Quick budget presets">
        {presets.map((preset) => {
          const isSelected = String(maxPrice) === String(preset.value);
          return (
            <button
              key={preset.label}
              type="button"
              className={`cb-choice-pill${isSelected ? " selected" : ""}`}
              onClick={() => onMaxPriceChange(preset.value)}
              aria-pressed={isSelected}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
