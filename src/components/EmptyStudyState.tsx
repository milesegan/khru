import type { StudyMode } from "../types";

type EmptyStudyStateProps = {
  hasMatches: boolean;
  mode: StudyMode;
  onPracticeAhead?: () => void;
  onBrowseDeck?: () => void;
};

/**
 * Explains why no card is currently due and offers clear next actions.
 */
export function EmptyStudyState({
  hasMatches,
  mode,
  onPracticeAhead,
  onBrowseDeck,
}: EmptyStudyStateProps) {
  const itemLabel = mode === "words" ? "words" : "sentences";

  return (
    <article className="flex w-full max-w-2xl flex-col items-center gap-4 text-center text-muted">
      <p className="m-0 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">
        {hasMatches
          ? "You are caught up for now."
          : `No ${itemLabel} in this category yet.`}
      </p>
      <p className="m-0 max-w-[42ch] text-base">
        {hasMatches
          ? `All scheduled ${itemLabel} in this category are reviewed. Come back when they are due, switch categories, or practice ahead.`
          : "Try another category or study mode to keep going."}
      </p>
      {hasMatches && (onPracticeAhead || onBrowseDeck) && (
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {onPracticeAhead && (
            <button
              type="button"
              onClick={onPracticeAhead}
              className="rounded-xl border border-ink bg-ink px-5 py-2 text-sm font-semibold text-paper transition-opacity duration-150 hover:opacity-90"
            >
              Practice ahead
            </button>
          )}
          {onBrowseDeck && (
            <button
              type="button"
              onClick={onBrowseDeck}
              className="studio-surface rounded-xl border border-edge bg-surface px-5 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-hover"
            >
              Browse deck
            </button>
          )}
        </div>
      )}
    </article>
  );
}
