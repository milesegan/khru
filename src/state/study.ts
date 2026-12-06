import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  applyRating,
  buildSessionQueue,
  createEmptyProgress,
  getMatchingItems,
  matchesCategory,
  migrateProgressToSparse,
  resetProgressForItemIds,
  setCardSuspended,
  STUDY_CATEGORY_OPTIONS,
} from "../lib/study";
import type {
  StudyCategory,
  StudyDecks,
  StudyMode,
  StudyPreferences,
  StudyProgress,
  StudyProgressEntry,
  StudyRating,
} from "../types";

const LEGACY_V1_STORAGE_KEY = "khru-study-v1";
const LEGACY_PROGRESS_STORAGE_KEY = "khru-study-progress-v2";
const LEGACY_SELECTION_STORAGE_KEY = "khru-study-selection-v1";

export const STUDY_STORAGE_KEY = "khru-study-v2";
export const STUDY_STORAGE_VERSION = 2;

const MAX_UNDO_HISTORY = 25;

export const DEFAULT_PREFERENCES: StudyPreferences = {
  drillMode: "read",
  fontStyle: "looped",
  playbackRate: 1,
  autoPlayOnReveal: false,
  showDecodeByDefault: false,
};

type StudySelection = {
  mode: StudyMode;
  category: StudyCategory;
};

type PersistedStudyState = StudySelection & {
  progress: StudyProgress;
  preferences: StudyPreferences;
};

export type UndoEntry = {
  mode: StudyMode;
  category: StudyCategory;
  itemId: string;
  rating: StudyRating;
  previousEntry: StudyProgressEntry | undefined;
  previousQueue: string[];
  previousPracticeAhead: boolean;
};

export type ImportResult = { ok: true } | { ok: false; error: string };

type StudyActions = {
  ensureSession: (decks: StudyDecks, now?: Date) => void;
  selectMode: (mode: StudyMode, decks: StudyDecks, now?: Date) => void;
  selectCategory: (
    category: StudyCategory,
    decks: StudyDecks,
    now?: Date,
  ) => void;
  revealCard: () => void;
  rateCurrentCard: (rating: StudyRating, decks: StudyDecks, now?: Date) => void;
  undoLastRating: () => void;
  jumpToCard: (
    mode: StudyMode,
    itemId: string,
    decks: StudyDecks,
    now?: Date,
  ) => void;
  toggleSuspendCard: (
    mode: StudyMode,
    itemId: string,
    decks: StudyDecks,
    now?: Date,
  ) => void;
  resetCardProgress: (
    mode: StudyMode,
    itemId: string,
    decks: StudyDecks,
    now?: Date,
  ) => void;
  resetActiveScope: (decks: StudyDecks, now?: Date) => void;
  enablePracticeAhead: (decks: StudyDecks, now?: Date) => void;
  updatePreferences: (patch: Partial<StudyPreferences>) => void;
  exportProgressJson: () => string;
  importProgressJson: (
    rawJson: string,
    decks: StudyDecks,
    now?: Date,
  ) => ImportResult;
};

type StudyState = PersistedStudyState & {
  queue: string[];
  queueInitialized: boolean;
  revealed: boolean;
  practiceAhead: boolean;
  undoStack: UndoEntry[];
  lastCelebrationId: number;
  actions: StudyActions;
};

function normalizeCategoryForMode(
  mode: StudyMode,
  category: StudyCategory | null | undefined,
): StudyCategory {
  const categoryOptions = STUDY_CATEGORY_OPTIONS[mode];
  const matchingCategory = categoryOptions.find(
    (option) => option.value === category,
  )?.value;

  return matchingCategory ?? "all";
}

function normalizeSelection(
  selection: Partial<StudySelection> | null | undefined,
): StudySelection {
  const mode = selection?.mode === "conversation" ? "conversation" : "words";

  return {
    mode,
    category: normalizeCategoryForMode(mode, selection?.category),
  };
}

function normalizePreferences(
  raw: Partial<StudyPreferences> | null | undefined,
): StudyPreferences {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_PREFERENCES };
  }

  return {
    drillMode: raw.drillMode === "listen" ? "listen" : "read",
    fontStyle:
      raw.fontStyle === "loopless" || raw.fontStyle === "mix"
        ? raw.fontStyle
        : "looped",
    playbackRate: raw.playbackRate === 0.75 ? 0.75 : 1,
    autoPlayOnReveal: Boolean(raw.autoPlayOnReveal),
    showDecodeByDefault: Boolean(raw.showDecodeByDefault),
  };
}

export function createInitialStudyState(): Omit<StudyState, "actions"> {
  return {
    mode: "words",
    category: "all",
    progress: createEmptyProgress(),
    preferences: { ...DEFAULT_PREFERENCES },
    queue: [],
    queueInitialized: false,
    revealed: false,
    practiceAhead: false,
    undoStack: [],
    lastCelebrationId: 0,
  };
}

function readStoredJSON<Value>(storage: Storage, key: string): Value | null {
  const raw = storage.getItem(key);

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as Value;
  } catch {
    return null;
  }
}

/**
 * Folds earlier v1 (`khru-study-v1`) or pre-zustand localStorage entries into
 * the sparse v2 persisted store on first read, stripping unreviewed dense items.
 */
export function migrateLegacyStudyState(storage: Storage) {
  if (storage.getItem(STUDY_STORAGE_KEY)) {
    return;
  }

  const v1Envelope = readStoredJSON<{
    state?: Partial<StudySelection> & { progress?: Record<string, unknown> };
  }>(storage, LEGACY_V1_STORAGE_KEY);

  if (v1Envelope?.state) {
    const persistedState: PersistedStudyState = {
      ...normalizeSelection(v1Envelope.state),
      progress: migrateProgressToSparse(
        v1Envelope.state.progress as Parameters<
          typeof migrateProgressToSparse
        >[0],
      ),
      preferences: { ...DEFAULT_PREFERENCES },
    };

    storage.setItem(
      STUDY_STORAGE_KEY,
      JSON.stringify({
        state: persistedState,
        version: STUDY_STORAGE_VERSION,
      }),
    );
    return;
  }

  const legacyProgress = readStoredJSON<
    Parameters<typeof migrateProgressToSparse>[0]
  >(storage, LEGACY_PROGRESS_STORAGE_KEY);
  const legacySelection = readStoredJSON<Partial<StudySelection>>(
    storage,
    LEGACY_SELECTION_STORAGE_KEY,
  );

  if (!legacyProgress && !legacySelection) {
    return;
  }

  const persistedState: PersistedStudyState = {
    ...normalizeSelection(legacySelection),
    progress: migrateProgressToSparse(legacyProgress),
    preferences: { ...DEFAULT_PREFERENCES },
  };

  storage.setItem(
    STUDY_STORAGE_KEY,
    JSON.stringify({ state: persistedState, version: STUDY_STORAGE_VERSION }),
  );
}

const studyStorage = createJSONStorage<PersistedStudyState>(() => ({
  getItem: (key) => {
    migrateLegacyStudyState(window.localStorage);
    return window.localStorage.getItem(key);
  },
  setItem: (key, value) => {
    if (window.localStorage.getItem(key) === value) {
      return;
    }

    window.localStorage.setItem(key, value);
  },
  removeItem: (key) => {
    window.localStorage.removeItem(key);
  },
}));

export const useStudyStore = create<StudyState>()(
  persist(
    (set, get) => ({
      ...createInitialStudyState(),
      actions: {
        ensureSession: (decks, now = new Date()) =>
          set((state) => {
            const deckIds = new Set(decks[state.mode].map((item) => item.id));
            const filteredQueue = state.queue.filter((id) => deckIds.has(id));

            if (
              state.queueInitialized &&
              filteredQueue.length === state.queue.length
            ) {
              return state;
            }

            const queue = buildSessionQueue(
              decks[state.mode],
              state.progress,
              state.mode,
              state.category,
              { now, practiceAhead: state.practiceAhead },
            );

            return {
              queue,
              queueInitialized: true,
              revealed: false,
            };
          }),

        selectMode: (mode, decks, now = new Date()) =>
          set((state) => {
            const nextCategory: StudyCategory = "all";
            const queue = buildSessionQueue(
              decks[mode],
              state.progress,
              mode,
              nextCategory,
              { now, practiceAhead: false },
            );

            return {
              mode,
              category: nextCategory,
              queue,
              queueInitialized: true,
              revealed: false,
              practiceAhead: false,
            };
          }),

        selectCategory: (category, decks, now = new Date()) =>
          set((state) => {
            const nextCategory = normalizeCategoryForMode(state.mode, category);
            const queue = buildSessionQueue(
              decks[state.mode],
              state.progress,
              state.mode,
              nextCategory,
              { now, practiceAhead: false },
            );

            return {
              category: nextCategory,
              queue,
              queueInitialized: true,
              revealed: false,
              practiceAhead: false,
            };
          }),

        revealCard: () => set({ revealed: true }),

        rateCurrentCard: (rating, decks, now = new Date()) =>
          set((state) => {
            const currentId = state.queue[0];
            if (!currentId) {
              return state;
            }

            const previousEntry = state.progress[state.mode][currentId];
            const nextProgress = applyRating(
              state.progress,
              state.mode,
              currentId,
              rating,
              now,
            );

            const remaining = state.queue.slice(1);
            let nextQueue = remaining;

            if (rating === "again") {
              // Re-insert missed cards a few slots ahead so the learner re-drills them.
              const reinsertIndex = Math.min(3, remaining.length);
              nextQueue = [
                ...remaining.slice(0, reinsertIndex),
                currentId,
                ...remaining.slice(reinsertIndex),
              ];
            } else if (remaining.length === 0) {
              // Rebuild once the current queue drains to catch any newly due cards.
              nextQueue = buildSessionQueue(
                decks[state.mode],
                nextProgress,
                state.mode,
                state.category,
                { now, practiceAhead: state.practiceAhead },
              );
            }

            const undoEntry: UndoEntry = {
              mode: state.mode,
              category: state.category,
              itemId: currentId,
              rating,
              previousEntry,
              previousQueue: state.queue,
              previousPracticeAhead: state.practiceAhead,
            };

            return {
              progress: nextProgress,
              queue: nextQueue,
              queueInitialized: true,
              revealed: false,
              undoStack: [
                ...state.undoStack.slice(-(MAX_UNDO_HISTORY - 1)),
                undoEntry,
              ],
              lastCelebrationId:
                rating === "known"
                  ? state.lastCelebrationId + 1
                  : state.lastCelebrationId,
            };
          }),

        undoLastRating: () =>
          set((state) => {
            const last = state.undoStack[state.undoStack.length - 1];
            if (!last) {
              return state;
            }

            const nextModeBucket = { ...state.progress[last.mode] };
            if (last.previousEntry) {
              nextModeBucket[last.itemId] = last.previousEntry;
            } else {
              delete nextModeBucket[last.itemId];
            }

            return {
              mode: last.mode,
              category: last.category,
              progress: {
                ...state.progress,
                [last.mode]: nextModeBucket,
              },
              queue: last.previousQueue,
              queueInitialized: true,
              revealed: false,
              practiceAhead: last.previousPracticeAhead,
              undoStack: state.undoStack.slice(0, -1),
            };
          }),

        jumpToCard: (mode, itemId, decks, now = new Date()) =>
          set((state) => {
            const targetItem = decks[mode].find((item) => item.id === itemId);
            if (!targetItem) {
              return state;
            }

            const nextCategory =
              mode === state.mode &&
              matchesCategory(targetItem, mode, state.category)
                ? state.category
                : "all";

            const baseQueue = buildSessionQueue(
              decks[mode],
              state.progress,
              mode,
              nextCategory,
              { now, practiceAhead: state.practiceAhead },
            ).filter((id) => id !== itemId);

            return {
              mode,
              category: nextCategory,
              queue: [itemId, ...baseQueue],
              queueInitialized: true,
              revealed: false,
            };
          }),

        toggleSuspendCard: (mode, itemId, decks, now = new Date()) =>
          set((state) => {
            const currentlySuspended =
              state.progress[mode][itemId]?.suspended === true;
            const nextProgress = setCardSuspended(
              state.progress,
              mode,
              itemId,
              !currentlySuspended,
            );

            let nextQueue = state.queue;
            let revealed = state.revealed;
            if (mode === state.mode) {
              if (!currentlySuspended) {
                if (state.queue[0] === itemId) {
                  revealed = false;
                }
                nextQueue = state.queue.filter((id) => id !== itemId);
              } else {
                nextQueue = buildSessionQueue(
                  decks[mode],
                  nextProgress,
                  mode,
                  state.category,
                  { now, practiceAhead: state.practiceAhead },
                );
              }
            }

            return {
              progress: nextProgress,
              queue: nextQueue,
              revealed,
            };
          }),

        resetCardProgress: (mode, itemId, decks, now = new Date()) =>
          set((state) => {
            const nextProgress = resetProgressForItemIds(state.progress, mode, [
              itemId,
            ]);
            const nextQueue =
              mode === state.mode
                ? buildSessionQueue(
                    decks[mode],
                    nextProgress,
                    mode,
                    state.category,
                    { now, practiceAhead: state.practiceAhead },
                  )
                : state.queue;

            return {
              progress: nextProgress,
              queue: nextQueue,
              queueInitialized:
                mode === state.mode ? true : state.queueInitialized,
              revealed: mode === state.mode ? false : state.revealed,
            };
          }),

        resetActiveScope: (decks, now = new Date()) =>
          set((state) => {
            const scopeItemIds = getMatchingItems(
              decks[state.mode],
              state.mode,
              "",
              state.category,
            ).map((item) => item.id);

            const nextProgress = resetProgressForItemIds(
              state.progress,
              state.mode,
              scopeItemIds,
            );
            const queue = buildSessionQueue(
              decks[state.mode],
              nextProgress,
              state.mode,
              state.category,
              { now, practiceAhead: false },
            );

            return {
              progress: nextProgress,
              queue,
              queueInitialized: true,
              revealed: false,
              practiceAhead: false,
              undoStack: [],
            };
          }),

        enablePracticeAhead: (decks, now = new Date()) =>
          set((state) => {
            const queue = buildSessionQueue(
              decks[state.mode],
              state.progress,
              state.mode,
              state.category,
              { now, practiceAhead: true },
            );

            return {
              queue,
              queueInitialized: true,
              revealed: false,
              practiceAhead: true,
            };
          }),

        updatePreferences: (patch) =>
          set((state) => ({
            preferences: normalizePreferences({
              ...state.preferences,
              ...patch,
            }),
            revealed:
              patch.drillMode && patch.drillMode !== state.preferences.drillMode
                ? false
                : state.revealed,
          })),

        exportProgressJson: () => {
          const { progress, preferences } = get();
          return JSON.stringify(
            {
              app: "khru-thai-tutor",
              version: STUDY_STORAGE_VERSION,
              exportedAt: new Date().toISOString(),
              progress,
              preferences,
            },
            null,
            2,
          );
        },

        importProgressJson: (rawJson, decks, now = new Date()) => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(rawJson);
          } catch {
            return { ok: false, error: "File is not valid JSON." };
          }

          if (!parsed || typeof parsed !== "object") {
            return { ok: false, error: "Backup data must be a JSON object." };
          }

          const record = parsed as Record<string, unknown>;
          const rawProgress =
            record.progress && typeof record.progress === "object"
              ? record.progress
              : "words" in record || "conversation" in record
                ? record
                : null;

          if (!rawProgress) {
            return {
              ok: false,
              error: "Backup JSON does not contain study progress.",
            };
          }

          const nextProgress = migrateProgressToSparse(
            rawProgress as Parameters<typeof migrateProgressToSparse>[0],
          );

          set((state) => {
            const nextPreferences =
              record.preferences && typeof record.preferences === "object"
                ? normalizePreferences(
                    record.preferences as Partial<StudyPreferences>,
                  )
                : state.preferences;

            const queue = buildSessionQueue(
              decks[state.mode],
              nextProgress,
              state.mode,
              state.category,
              { now, practiceAhead: false },
            );

            return {
              progress: nextProgress,
              preferences: nextPreferences,
              queue,
              queueInitialized: true,
              revealed: false,
              practiceAhead: false,
              undoStack: [],
            };
          });

          return { ok: true };
        },
      },
    }),
    {
      name: STUDY_STORAGE_KEY,
      version: STUDY_STORAGE_VERSION,
      storage: studyStorage,
      partialize: (state): PersistedStudyState => ({
        mode: state.mode,
        category: state.category,
        progress: state.progress,
        preferences: state.preferences,
      }),
      merge: (persistedState, currentState): StudyState => {
        const persisted = (persistedState ??
          {}) as Partial<PersistedStudyState>;

        return {
          ...currentState,
          ...normalizeSelection(persisted),
          progress: migrateProgressToSparse(persisted.progress),
          preferences: normalizePreferences(persisted.preferences),
          queue: [],
          queueInitialized: false,
          revealed: false,
          practiceAhead: false,
          undoStack: [],
        };
      },
    },
  ),
);

export function useStudyActions() {
  return useStudyStore((state) => state.actions);
}
