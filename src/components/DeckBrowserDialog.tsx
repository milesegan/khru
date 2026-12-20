import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  LuArchive,
  LuArchiveRestore,
  LuPlay,
  LuRotateCcw,
  LuSearch,
  LuVolume2,
  LuX,
} from "react-icons/lu";
import { audioController, getStudyAudioSrc } from "../lib/audio";
import {
  attachLightDismissFallback,
  closeModalDialog,
  openModalDialog,
} from "../lib/dialog";
import {
  isDueEntry,
  isMasteredEntry,
  isSuspendedEntry,
  searchStudyItems,
} from "../lib/study";
import type { StudyDecks, StudyMode, StudyProgress } from "../types";

type StatusFilter = "all" | "due" | "new" | "mastered" | "suspended";

type DeckBrowserDialogProps = {
  open: boolean;
  initialMode: StudyMode;
  decks: StudyDecks;
  progress: StudyProgress;
  playbackRate: 0.75 | 1;
  onStudyCard: (mode: StudyMode, itemId: string) => void;
  onToggleSuspend: (mode: StudyMode, itemId: string) => void;
  onResetCard: (mode: StudyMode, itemId: string) => void;
  onClose: () => void;
};

/**
 * Native modal <dialog closedby="any"> for searching, inspecting, un-mastering,
 * retiring, or jumping directly to any card across both decks.
 */
export function DeckBrowserDialog({
  open,
  initialMode,
  decks,
  progress,
  playbackRate,
  onStudyCard,
  onToggleSuspend,
  onResetCard,
  onClose,
}: DeckBrowserDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [browseModeOverride, setBrowseModeOverride] =
    useState<StudyMode | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const browseMode = browseModeOverride ?? initialMode;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      openModalDialog(dialog);
      return attachLightDismissFallback(dialog, () => {
        setBrowseModeOverride(null);
        onClose();
      });
    }

    closeModalDialog(dialog);
    return undefined;
  }, [open, onClose]);

  const filteredItems = useMemo(() => {
    if (!open) {
      return [];
    }
    const now = new Date();
    const matched = searchStudyItems(decks[browseMode], query);

    return matched.filter((item) => {
      const entry = progress[browseMode][item.id];
      if (statusFilter === "all") return true;
      if (statusFilter === "suspended") return isSuspendedEntry(entry);
      if (statusFilter === "new") return !entry;
      if (statusFilter === "mastered") return isMasteredEntry(entry);
      if (statusFilter === "due") return isDueEntry(entry, now);
      return true;
    });
  }, [open, decks, browseMode, progress, query, statusFilter]);

  function handleDismiss() {
    setBrowseModeOverride(null);
    if (dialogRef.current) {
      closeModalDialog(dialogRef.current);
      if (typeof dialogRef.current.close !== "function") {
        onClose();
      }
    }
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        setBrowseModeOverride(null);
        onClose();
      }}
      className="app-dialog m-auto h-[min(42rem,88dvh)] w-[min(44rem,calc(100%-2rem))] rounded-2xl p-5 shadow-xl md:p-6"
    >
      <div className="flex items-center justify-between gap-4 border-b border-edge/50 pb-3">
        <h1
          id={titleId}
          className="m-0 font-display text-xl font-semibold tracking-[-0.02em] text-ink"
        >
          Browse &amp; search deck
        </h1>
        <button
          type="button"
          aria-label="Close deck browser"
          onClick={handleDismiss}
          className="inline-grid h-8 w-8 place-items-center rounded-xl border border-edge bg-surface text-muted hover:border-accent hover:text-ink"
        >
          <LuX aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-edge bg-surface p-0.5">
            {(["words", "conversation"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={browseMode === tab}
                onClick={() => setBrowseModeOverride(tab)}
                className={`rounded-[0.55rem] px-3 py-1 text-xs font-medium capitalize transition-colors ${
                  browseMode === tab
                    ? "bg-ink text-paper"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab} ({decks[tab].length})
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[12rem]">
            <LuSearch
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Thai, transliteration, or English..."
              aria-label="Search deck cards"
              autoFocus
              className="w-full rounded-xl border border-edge bg-surface py-1.5 pr-3 pl-9 text-sm text-ink outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All"],
                ["due", "Due"],
                ["new", "New"],
                ["mastered", "Mastered"],
                ["suspended", "Retired"],
              ] as const
            ).map(([filter, label]) => (
              <button
                key={filter}
                type="button"
                aria-pressed={statusFilter === filter}
                onClick={() => setStatusFilter(filter)}
                className={`rounded-lg border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                  statusFilter === filter
                    ? "border-ink bg-ink text-paper"
                    : "border-edge bg-transparent text-muted hover:border-accent hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="font-mono text-xs text-muted">
            {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "card" : "cards"}
          </span>
        </div>
      </div>

      <ul className="mt-3 mb-0 flex-1 list-none space-y-2 overflow-y-auto p-0 pr-1">
        {filteredItems.length === 0 ? (
          <li className="py-10 text-center text-sm text-muted">
            No matching cards.
          </li>
        ) : (
          filteredItems.slice(0, 120).map((item) => {
            const entry = progress[browseMode][item.id];
            const suspended = isSuspendedEntry(entry);
            const mastered = isMasteredEntry(entry);
            const badge = suspended
              ? "Retired"
              : mastered
                ? `Mastered · ${entry?.intervalDays ?? 0}d`
                : entry
                  ? entry.state === "learning"
                    ? "Learning"
                    : `Review · ${entry.intervalDays}d`
                  : "New";

            return (
              <li
                key={item.id}
                className="studio-surface flex items-center justify-between gap-3 rounded-xl border border-edge bg-surface px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-lg font-medium text-ink">
                      {item.thai}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      {item.transliteration}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[0.65rem] font-medium ${
                        mastered
                          ? "bg-success-soft text-success"
                          : "bg-paper-strong text-muted"
                      }`}
                    >
                      {badge}
                    </span>
                  </div>
                  <p className="m-0 truncate text-sm text-muted">
                    {item.meaning}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Listen to ${item.thai}`}
                    onClick={() =>
                      void audioController.playSpeech(
                        getStudyAudioSrc(browseMode, item.id),
                        playbackRate,
                      )
                    }
                    className="inline-grid h-8 w-8 place-items-center rounded-lg border border-edge bg-paper text-accent hover:border-accent hover:bg-surface-hover"
                  >
                    <LuVolume2 aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Study ${item.thai} now`}
                    onClick={() => {
                      onStudyCard(browseMode, item.id);
                      handleDismiss();
                    }}
                    className="inline-grid h-8 w-8 place-items-center rounded-lg border border-edge bg-paper text-muted hover:border-accent hover:text-ink"
                  >
                    <LuPlay aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                  {entry && (
                    <button
                      type="button"
                      aria-label={`Reset progress for ${item.thai}`}
                      onClick={() => onResetCard(browseMode, item.id)}
                      className="inline-grid h-8 w-8 place-items-center rounded-lg border border-edge bg-paper text-muted hover:border-accent hover:text-ink"
                    >
                      <LuRotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={
                      suspended ? `Restore ${item.thai}` : `Retire ${item.thai}`
                    }
                    onClick={() => onToggleSuspend(browseMode, item.id)}
                    className="inline-grid h-8 w-8 place-items-center rounded-lg border border-edge bg-paper text-muted hover:border-accent hover:text-ink"
                  >
                    {suspended ? (
                      <LuArchiveRestore
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                    ) : (
                      <LuArchive aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </li>
            );
          })
        )}
        {filteredItems.length > 120 && (
          <li className="py-2 text-center text-xs text-muted">
            Showing first 120 of {filteredItems.length} cards — type to narrow
            results.
          </li>
        )}
      </ul>
    </dialog>
  );
}
