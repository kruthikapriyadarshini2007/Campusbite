import { parseValidBudgetCap } from "../utils/foodFilters.js";

const DEFAULT_PRESETS = [
  { label: "Any Price", value: "" },
  { label: "Under ₹100", value: "100" },
  { label: "Under ₹150", value: "150" },
  { label: "Under ₹200", value: "200" },
  { label: "Under ₹250", value: "250" }
];

const BLOCKED_NUMBER_KEYS = new Set(["-", "+", "e", "E"]);

export default function BudgetFilter({
  maxPrice,
  onMaxPriceChange,
  presets = DEFAULT_PRESETS,
  label = "Maximum Budget (₹)"
}) {
  const parsedCap = parseValidBudgetCap(maxPrice);
  const isInvalid = Number.isNaN(parsedCap);
  const hasCustomValidValue =
    parsedCap !== null &&
    !isInvalid &&
    !presets.some((preset) => preset.value !== "" && Number(preset.value) === parsedCap);

  function handleKeyDown(event) {
    if (BLOCKED_NUMBER_KEYS.has(event.key)) {
      event.preventDefault();
    }
  }

  function handleInputChange(event) {
    const raw = event.target.value;
    if (raw === "") {
      onMaxPriceChange("");
      return;
    }
    onMaxPriceChange(raw);
  }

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
            inputMode="numeric"
            className={`cb-input cb-budget-number-input${isInvalid ? " is-invalid" : ""}`}
            placeholder="e.g. 150"
            value={maxPrice}
            onKeyDown={handleKeyDown}
            onChange={handleInputChange}
            aria-invalid={isInvalid}
            aria-describedby={isInvalid ? "cb-budget-error-msg" : undefined}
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

      {isInvalid && (
        <span id="cb-budget-error-msg" className="cb-field-error" role="alert">
          Budget cannot be negative or invalid. Please enter ₹0 or more.
        </span>
      )}

      <div className="cb-choice-grid" role="group" aria-label="Quick budget presets">
        {presets.map((preset) => {
          const isSelected =
            preset.value === ""
              ? maxPrice === ""
              : parsedCap !== null && !isInvalid && Number(preset.value) === parsedCap;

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

        {hasCustomValidValue && (
          <span className="cb-choice-pill selected" aria-live="polite">
            Custom: Up to ₹{parsedCap}
          </span>
        )}
      </div>
    </div>
  );
}
