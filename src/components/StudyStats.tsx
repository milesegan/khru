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
    <section className="w-full max-w-[34rem] px-3 py-2 text-left md:px-5">
      <div className="grid justify-items-center gap-3.5">
        <div
          aria-hidden="true"
          className="h-1 w-full max-w-[24rem] overflow-hidden rounded-full bg-edge/35"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${masteredPct}%` }}
          />
        </div>

        <div className="grid w-full max-w-[28rem] grid-cols-4 gap-2 text-center md:gap-4">
          <article className="grid gap-0.5 border-r border-edge/35 pr-2">
            <span className="text-[0.64rem] uppercase tracking-[0.16em] text-muted">
              Due
            </span>
            <strong
              data-testid="due-count"
              className="font-serif text-[1.4rem] font-medium leading-none text-ink md:text-[1.6rem]"
            >
              {dueWords}
            </strong>
          </article>
          <article className="grid gap-0.5 border-r border-edge/35 pr-2">
            <span className="text-[0.64rem] uppercase tracking-[0.16em] text-muted">
              New
            </span>
            <strong
              data-testid="new-count"
              className="font-serif text-[1.4rem] font-medium leading-none text-ink md:text-[1.6rem]"
            >
              {newWords}
            </strong>
          </article>
          <article className="grid gap-0.5 border-r border-edge/35 pr-2">
            <span className="text-[0.64rem] uppercase tracking-[0.16em] text-muted">
              Mastered
            </span>
            <strong
              data-testid="known-count"
              className="font-serif text-[1.4rem] font-medium leading-none text-ink md:text-[1.6rem]"
            >
              {knownWords}
            </strong>
          </article>
          <article className="grid gap-0.5">
            <span className="text-[0.64rem] uppercase tracking-[0.16em] text-muted">
              Deck
            </span>
            <strong
              data-testid="total-count"
              className="font-serif text-[1.4rem] font-medium leading-none text-ink md:text-[1.6rem]"
            >
              {totalWords}
            </strong>
          </article>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {onUndo && canUndo && (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full border border-edge/70 bg-surface px-3 py-1.5 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-hover"
              aria-label="Undo last rating"
              onClick={onUndo}
            >
              <LuUndo2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
          )}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-edge/55 bg-transparent px-3 py-1.5 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted transition-[border-color,color,background] duration-200 hover:border-accent/40 hover:bg-surface hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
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
