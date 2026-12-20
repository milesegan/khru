import { useEffect, useMemo, useState } from "react";
import { ConfirmResetDialog } from "./components/ConfirmResetDialog";
import { DeckBrowserDialog } from "./components/DeckBrowserDialog";
import { EmptyStudyState } from "./components/EmptyStudyState";
import { HeroHeader } from "./components/HeroHeader";
import { SettingsDialog } from "./components/SettingsDialog";
import { StudyCard } from "./components/StudyCard";
import {
  StudyControls,
  type CategoryProgressBadge,
} from "./components/StudyControls";
import { StudyStats } from "./components/StudyStats";
import { conversation as defaultConversation } from "./data/conversation";
import { words as defaultWords } from "./data/words";
import { audioController, getStudyAudioSrc } from "./lib/audio";
import {
  getCategorySummary,
  getMatchingItems,
  STUDY_CATEGORY_OPTIONS,
} from "./lib/study";
import {
  applyThemeMeta,
  readStoredTheme,
  setThemePreference,
  subscribeToExternalThemeChanges,
} from "./lib/theme";
import { useStudyActions, useStudyStore } from "./state/study";
import type {
  StudyCategory,
  StudyDecks,
  StudyEntry,
  StudyMode,
  ThemePreference,
} from "./types";

type AppProps = {
  words?: StudyEntry[];
  conversation?: StudyEntry[];
};

type StudyViewProps = {
  decks: StudyDecks;
};

function StudyView({ decks }: StudyViewProps) {
  const mode = useStudyStore((state) => state.mode);
  const category = useStudyStore((state) => state.category);
  const progress = useStudyStore((state) => state.progress);
  const preferences = useStudyStore((state) => state.preferences);
  const queue = useStudyStore((state) => state.queue);
  const queueInitialized = useStudyStore((state) => state.queueInitialized);
  const revealed = useStudyStore((state) => state.revealed);
  const undoStack = useStudyStore((state) => state.undoStack);
  const lastCelebrationId = useStudyStore((state) => state.lastCelebrationId);

  const {
    ensureSession,
    selectMode,
    selectCategory,
    revealCard,
    rateCurrentCard,
    undoLastRating,
    jumpToCard,
    toggleSuspendCard,
    resetCardProgress,
    resetActiveScope,
    enablePracticeAhead,
    updatePreferences,
    exportProgressJson,
    importProgressJson,
  } = useStudyActions();

  const [browserOpen, setBrowserOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>(() => readStoredTheme());
  const [dismissedCelebrationId, setDismissedCelebrationId] = useState(0);
  const showCelebrationToast =
    lastCelebrationId > 0 && dismissedCelebrationId !== lastCelebrationId;

  const activeDeck = decks[mode];
  const categoryOptions = STUDY_CATEGORY_OPTIONS[mode];

  const wordsById = useMemo(
    () => new Map(decks.words.map((item) => [item.id, item] as const)),
    [decks.words],
  );
  const activeDeckById = useMemo(
    () => new Map(activeDeck.map((item) => [item.id, item] as const)),
    [activeDeck],
  );

  // Build the deterministic session queue once on mount or deck change.
  useEffect(() => {
    ensureSession(decks);
  }, [decks, ensureSession]);

  // Keep <meta name="color-scheme"> synchronized with stored preference & other tabs.
  useEffect(() => {
    applyThemeMeta(theme);
    return subscribeToExternalThemeChanges(setTheme);
  }, [theme]);

  // Preload the next card's pronunciation audio for instant playback.
  const nextCardId = queue[1];
  const nextCard = nextCardId ? activeDeckById.get(nextCardId) : undefined;
  useEffect(() => {
    if (nextCard) {
      audioController.preload(getStudyAudioSrc(mode, nextCard));
    }
  }, [mode, nextCard]);

  // Show a brief non-blocking emerald celebration feedback when marking Easy.
  useEffect(() => {
    if (lastCelebrationId === 0) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setDismissedCelebrationId(lastCelebrationId);
    }, 1800);

    return () => window.clearTimeout(timeoutId);
  }, [lastCelebrationId]);

  const currentItemId = queue[0];
  const currentItem = currentItemId
    ? (activeDeckById.get(currentItemId) ?? null)
    : null;
  const currentCardKey = currentItem ? `${mode}:${currentItem.id}` : "";
  const currentProgressEntry = currentItem
    ? progress[mode][currentItem.id]
    : undefined;

  const categoryItems = useMemo(
    () => getMatchingItems(activeDeck, mode, "", category),
    [activeDeck, mode, category],
  );

  const summary = useMemo(
    () => getCategorySummary(activeDeck, progress, mode, category),
    [activeDeck, progress, mode, category],
  );

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<StudyCategory, CategoryProgressBadge>> = {};
    for (const option of categoryOptions) {
      const optionSummary = getCategorySummary(
        activeDeck,
        progress,
        mode,
        option.value,
      );
      counts[option.value] = {
        mastered: optionSummary.mastered,
        total: optionSummary.total,
      };
    }
    return counts;
  }, [activeDeck, progress, mode, categoryOptions]);

  const selectedCategoryLabel =
    categoryOptions.find((option) => option.value === category)?.label ??
    (mode === "words" ? "All words" : "All sentences");
  const itemLabel = mode === "words" ? "words" : "sentences";
  const resetLabel =
    category === "all"
      ? `Clear all ${itemLabel} progress in ${mode === "words" ? "Words" : "Conversation"} mode? Your other deck will not be affected.`
      : `Clear study progress for ${selectedCategoryLabel} (${itemLabel})?`;

  function handleThemeChange(nextTheme: ThemePreference) {
    setTheme(nextTheme);
    setThemePreference(nextTheme);
  }

  function handleModeChange(nextMode: StudyMode) {
    if (nextMode === mode) return;
    selectMode(nextMode, decks);
  }

  function handleCategoryChange(nextCategory: StudyCategory) {
    selectCategory(nextCategory, decks);
  }

  function handleTogglePlaybackRate() {
    updatePreferences({
      playbackRate: preferences.playbackRate === 1 ? 0.75 : 1,
    });
  }

  return (
    <main className="mx-auto grid min-h-dvh w-[min(1120px,calc(100%-2rem))] grid-rows-[auto_minmax(0,1fr)_auto] gap-6 py-5 md:gap-8 md:py-6">
      <header className="grid gap-4">
        <HeroHeader
          onOpenBrowser={() => setBrowserOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <StudyControls
          mode={mode}
          category={category}
          drillMode={preferences.drillMode}
          categoryOptions={categoryOptions}
          categoryCounts={categoryCounts}
          onModeChange={handleModeChange}
          onCategoryChange={handleCategoryChange}
          onDrillModeChange={(drillMode) => updatePreferences({ drillMode })}
        />
      </header>

      <div className="relative grid place-items-center">
        {showCelebrationToast && (
          <div
            role="status"
            aria-live="polite"
            className="known-celebration pointer-events-auto absolute top-0 z-10 flex animate-fade-in items-center gap-2 rounded-full border border-success/40 bg-success-soft px-3.5 py-1 text-xs font-medium text-success shadow-sm"
          >
            <span>Scheduled for later review</span>
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={undoLastRating}
                className="underline decoration-current underline-offset-2 hover:opacity-80"
              >
                Undo
              </button>
            )}
          </div>
        )}

        {currentItem ? (
          <StudyCard
            key={currentCardKey}
            item={currentItem}
            mode={mode}
            revealed={revealed}
            progressEntry={currentProgressEntry}
            drillMode={preferences.drillMode}
            fontStyle={preferences.fontStyle}
            playbackRate={preferences.playbackRate}
            autoPlayOnReveal={preferences.autoPlayOnReveal}
            showDecodeByDefault={preferences.showDecodeByDefault}
            wordsById={wordsById}
            onReveal={revealCard}
            onPlayRewardAudio={() => void audioController.playRewardChime()}
            onRate={(rating) => rateCurrentCard(rating, decks)}
            onTogglePlaybackRate={handleTogglePlaybackRate}
            onUndo={undoStack.length > 0 ? undoLastRating : undefined}
          />
        ) : queueInitialized ? (
          <EmptyStudyState
            mode={mode}
            hasMatches={categoryItems.length > 0}
            onPracticeAhead={() => enablePracticeAhead(decks)}
            onBrowseDeck={() => setBrowserOpen(true)}
          />
        ) : null}
      </div>

      <footer className="grid justify-center">
        <StudyStats
          totalWords={summary.total}
          knownWords={summary.mastered}
          dueWords={summary.due}
          newWords={summary.newCount}
          reviewedWords={summary.reviewed}
          canUndo={undoStack.length > 0}
          resetLabel={resetLabel}
          onUndo={undoLastRating}
          onRequestReset={() => setResetDialogOpen(true)}
        />
      </footer>

      <DeckBrowserDialog
        open={browserOpen}
        initialMode={mode}
        decks={decks}
        progress={progress}
        playbackRate={preferences.playbackRate}
        onStudyCard={(targetMode, itemId) =>
          jumpToCard(targetMode, itemId, decks)
        }
        onToggleSuspend={(targetMode, itemId) =>
          toggleSuspendCard(targetMode, itemId, decks)
        }
        onResetCard={(targetMode, itemId) =>
          resetCardProgress(targetMode, itemId, decks)
        }
        onClose={() => setBrowserOpen(false)}
      />

      <SettingsDialog
        open={settingsOpen}
        theme={theme}
        preferences={preferences}
        onThemeChange={handleThemeChange}
        onPreferencesChange={updatePreferences}
        onExportProgress={exportProgressJson}
        onImportProgress={(rawJson) => importProgressJson(rawJson, decks)}
        onClose={() => setSettingsOpen(false)}
      />

      <ConfirmResetDialog
        open={resetDialogOpen}
        message={resetLabel}
        onConfirm={() => {
          setResetDialogOpen(false);
          resetActiveScope(decks);
        }}
        onCancel={() => setResetDialogOpen(false)}
      />
    </main>
  );
}

export default function App({
  words = defaultWords,
  conversation = defaultConversation,
}: AppProps) {
  const decks = useMemo(() => ({ words, conversation }), [words, conversation]);

  return <StudyView decks={decks} />;
}
