import { LuChevronDown, LuHeadphones, LuBookOpen } from "react-icons/lu";
import { STUDY_MODE_OPTIONS, type StudyCategoryOption } from "../lib/study";
import type { DrillMode, StudyCategory, StudyMode } from "../types";

export type CategoryProgressBadge = {
  mastered: number;
  total: number;
};

type StudyControlsProps = {
  mode: StudyMode;
  category: StudyCategory;
  drillMode?: DrillMode;
  categoryOptions: StudyCategoryOption[];
  categoryCounts?: Partial<Record<StudyCategory, CategoryProgressBadge>>;
  onModeChange: (mode: StudyMode) => void;
  onCategoryChange: (category: StudyCategory) => void;
  onDrillModeChange?: (drillMode: DrillMode) => void;
};

function formatOptionLabel(
  option: StudyCategoryOption,
  counts?: CategoryProgressBadge,
) {
  if (!counts) {
    return option.label;
  }
  return `${option.label} (${counts.mastered}/${counts.total})`;
}

/**
 * Collects the mode, category, and drill-direction controls that shape the session queue.
 */
export function StudyControls({
  mode,
  category,
  drillMode = "read",
  categoryOptions,
  categoryCounts,
  onModeChange,
  onCategoryChange,
  onDrillModeChange,
}: StudyControlsProps) {
  const allOptions = categoryOptions.filter((option) => !option.group);
  const ageOptions = categoryOptions.filter((option) => option.group === "age");
  const topicOptions = categoryOptions.filter(
    (option) => option.group === "topic",
  );

  return (
    <div className="study-controls flex flex-wrap items-end justify-between gap-4">
      <div className="deck-controls flex flex-wrap items-end gap-4 sm:gap-6">
        <div className="grid gap-1">
          <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.16em] text-muted">
            Deck
          </span>
          <div
            role="group"
            aria-label="Study mode"
            className="studio-surface inline-flex rounded-xl border border-edge bg-surface p-0.5"
          >
            {STUDY_MODE_OPTIONS.map((option) => {
              const active = option.value === mode;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onModeChange(option.value)}
                  className={`rounded-[0.6rem] px-3.5 py-1 text-sm font-medium transition-colors duration-150 ${
                    active ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="grid min-w-[12.5rem] gap-1 font-mono text-[0.65rem] font-medium uppercase tracking-[0.16em] text-muted">
          <span>Category</span>
          <div className="relative">
            <select
              className="w-full cursor-pointer appearance-none rounded-none border-0 border-b-2 border-edge bg-transparent px-0 py-1 pr-6 font-sans text-base font-medium normal-case tracking-normal text-ink transition-colors duration-150 outline-none focus:border-accent"
              aria-label="Study category"
              value={category}
              onChange={(event) =>
                onCategoryChange(event.target.value as StudyCategory)
              }
            >
              {allOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {formatOptionLabel(option, categoryCounts?.[option.value])}
                </option>
              ))}
              {ageOptions.length > 0 && (
                <optgroup label="Age levels">
                  {ageOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {formatOptionLabel(
                        option,
                        categoryCounts?.[option.value],
                      )}
                    </option>
                  ))}
                </optgroup>
              )}
              {topicOptions.length > 0 && (
                <optgroup label="Topics">
                  {topicOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {formatOptionLabel(
                        option,
                        categoryCounts?.[option.value],
                      )}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <LuChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-2 h-4 w-4 text-muted"
            />
          </div>
        </label>
      </div>

      {onDrillModeChange && (
        <div className="grid gap-1">
          <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.16em] text-muted">
            Drill
          </span>
          <div
            role="group"
            aria-label="Drill direction"
            className="studio-surface inline-flex rounded-xl border border-edge bg-surface p-0.5"
          >
            <button
              type="button"
              aria-pressed={drillMode === "read"}
              onClick={() => onDrillModeChange("read")}
              className={`inline-flex items-center gap-1.5 rounded-[0.6rem] px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                drillMode === "read"
                  ? "bg-ink text-paper"
                  : "text-muted hover:text-ink"
              }`}
            >
              <LuBookOpen aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="drill-label">Read</span>
            </button>
            <button
              type="button"
              aria-pressed={drillMode === "listen"}
              onClick={() => onDrillModeChange("listen")}
              className={`inline-flex items-center gap-1.5 rounded-[0.6rem] px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                drillMode === "listen"
                  ? "bg-ink text-paper"
                  : "text-muted hover:text-ink"
              }`}
            >
              <LuHeadphones aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="drill-label">Listen</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
