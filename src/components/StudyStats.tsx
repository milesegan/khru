import { LuRotateCcw, LuUndo2 } from "react-icons/lu";

type StudyStatsProps = {
  totalWords: number;
  knownWords: number;
  dueWords?: number;
  newWords?: number;
  reviewedWords?: number;
  canUndo?: boolean;
  resetLabel: string;
  onUndo?: () => void;
  onRequestReset: () => void;
};

/**
 * Displays session counters (due, new, mastered), a progress bar, undo, and reset trigger.
 */
export function StudyStats({
  totalWords,
  knownWords,
  dueWords = 0,
  newWords = 0,
  reviewedWords,
  canUndo = false,
  resetLabel,
  onUndo,
  onRequestReset,
}: StudyStatsProps) {
  const hasProgress = (reviewedWords ?? knownWords) > 0;
  const masteredPct =
    totalWords > 0
      ? Math.min(100, Math.round((knownWords / totalWords) * 100))
      : 0;

  return (
    <section className="w-full max-w-[34rem] px-3 py-1.5 text-left md:px-5">
      <div className="study-stats grid justify-items-center gap-3">
        <div
          aria-hidden="true"
          className="h-1 w-full max-w-[24rem] overflow-hidden rounded-full bg-edge/50"
        >
          <div
            className="h-full rounded-full bg-success transition-[width] duration-300"
            style={{ width: `${masteredPct}%` }}
          />
        </div>

        <div className="study-counts grid w-full max-w-[28rem] grid-cols-4 gap-2 text-center md:gap-4">
          <article className="grid gap-0.5 border-r border-edge/50 pr-2">
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted">
              Due
            </span>
            <strong
              data-testid="due-count"
              className="font-mono text-[1.3rem] font-semibold leading-none tabular-nums text-ink md:text-[1.45rem]"
            >
              {dueWords}
            </strong>
          </article>
          <article className="grid gap-0.5 border-r border-edge/50 pr-2">
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted">
              New
            </span>
            <strong
              data-testid="new-count"
              className="font-mono text-[1.3rem] font-semibold leading-none tabular-nums text-ink md:text-[1.45rem]"
            >
              {newWords}
            </strong>
          </article>
          <article className="grid gap-0.5 border-r border-edge/50 pr-2">
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted">
              Mastered
            </span>
            <strong
              data-testid="known-count"
              className="font-mono text-[1.3rem] font-semibold leading-none tabular-nums text-success md:text-[1.45rem]"
            >
              {knownWords}
            </strong>
          </article>
          <article className="grid gap-0.5">
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-muted">
              Deck
            </span>
            <strong
              data-testid="total-count"
              className="font-mono text-[1.3rem] font-semibold leading-none tabular-nums text-ink md:text-[1.45rem]"
            >
              {totalWords}
            </strong>
          </article>
        </div>

        <div className="progress-actions flex flex-wrap items-center justify-center gap-2">
          {onUndo && canUndo && (
            <button
              type="button"
              className="studio-surface inline-flex items-center gap-1.5 rounded-lg border border-edge bg-surface px-3 py-1.5 font-mono text-[0.68rem] font-medium uppercase tracking-[0.12em] text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-hover"
              aria-label="Undo last rating"
              onClick={onUndo}
            >
              <LuUndo2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
          )}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-edge/65 bg-transparent px-3 py-1.5 font-mono text-[0.68rem] font-medium uppercase tracking-[0.12em] text-muted transition-[border-color,color,background] duration-150 hover:border-accent/50 hover:bg-surface hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Reset study progress"
            title={resetLabel}
            onClick={onRequestReset}
            disabled={!hasProgress}
          >
            <LuRotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Reset progress</span>
          </button>
        </div>
      </div>
    </section>
  );
}
