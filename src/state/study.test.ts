import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  migrateLegacyStudyState,
  STUDY_STORAGE_KEY,
  STUDY_STORAGE_VERSION,
  useStudyStore,
} from "./study";
import type { StudyDecks } from "../types";

const LEGACY_V1_STORAGE_KEY = "khru-study-v1";
const LEGACY_PROGRESS_STORAGE_KEY = "khru-study-progress-v2";
const LEGACY_SELECTION_STORAGE_KEY = "khru-study-selection-v1";

const decks: StudyDecks = {
  words: [
    {
      id: "chan",
      thai: "ฉัน",
      transliteration: "chǎn",
      meaning: "I; me",
      note: "",
      difficulty: 1,
      tags: ["pronoun", "age-6"],
    },
    {
      id: "baan",
      thai: "บ้าน",
      transliteration: "bâan",
      meaning: "house",
      note: "",
      difficulty: 2,
      tags: ["place", "age-7"],
    },
  ],
  conversation: [
    {
      id: "conv-sawasdee",
      thai: "สวัสดีครับ",
      transliteration: "sà-wàt-di khráp",
      meaning: "Hello.",
      note: "",
      difficulty: 1,
      tags: ["greetings"],
    },
  ],
};

function readPersistedState() {
  const raw = window.localStorage.getItem(STUDY_STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}

describe("study store", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe("migrateLegacyStudyState", () => {
    it("migrates v1 dense store data into sparse v2 format", () => {
      window.localStorage.setItem(
        LEGACY_V1_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          state: {
            mode: "words",
            category: "food",
            progress: {
              words: {
                chan: {
                  familiarity: 2,
                  exposureCount: 3,
                  lastRating: "known",
                  lastReviewedAt: "2026-01-01T00:00:00.000Z",
                  dueAt: "2026-01-04T00:00:00.000Z",
                },
                unseen: {
                  familiarity: 0,
                  exposureCount: 0,
                  lastRating: null,
                  lastReviewedAt: null,
                  dueAt: null,
                },
              },
              conversation: {},
            },
          },
        }),
      );

      migrateLegacyStudyState(window.localStorage);

      const migrated = readPersistedState();
      expect(migrated.version).toBe(STUDY_STORAGE_VERSION);
      expect(migrated.state.mode).toBe("words");
      expect(migrated.state.category).toBe("food");
      expect(Object.keys(migrated.state.progress.words)).toEqual(["chan"]);
      expect(migrated.state.progress.words.chan.state).toBe("mastered");
    });

    it("folds pre-zustand legacy keys into sparse v2 format", () => {
      window.localStorage.setItem(
        LEGACY_PROGRESS_STORAGE_KEY,
        JSON.stringify({
          words: {
            chan: {
              familiarity: 2,
              exposureCount: 1,
              lastRating: "known",
              lastReviewedAt: "2026-01-01T00:00:00.000Z",
              dueAt: "2026-01-04T00:00:00.000Z",
            },
          },
          conversation: {},
        }),
      );
      window.localStorage.setItem(
        LEGACY_SELECTION_STORAGE_KEY,
        JSON.stringify({ mode: "conversation", category: "directions" }),
      );

      migrateLegacyStudyState(window.localStorage);

      const migrated = readPersistedState();
      expect(migrated.state.mode).toBe("conversation");
      expect(migrated.state.category).toBe("directions");
      expect(Object.keys(migrated.state.progress.words)).toEqual(["chan"]);
    });

    it("ignores unreadable legacy JSON", () => {
      window.localStorage.setItem(LEGACY_PROGRESS_STORAGE_KEY, "{not json");
      window.localStorage.setItem(LEGACY_SELECTION_STORAGE_KEY, "{not json");

      migrateLegacyStudyState(window.localStorage);

      expect(readPersistedState()).toBeNull();
    });
  });

  describe("domain actions", () => {
    it("commits ratings immediately, supports undo, and re-inserts missed cards", () => {
      const actions = useStudyStore.getState().actions;
      const now = new Date("2026-03-11T10:00:00.000Z");

      actions.ensureSession(decks, now);
      expect(useStudyStore.getState().queue).toEqual(["chan", "baan"]);

      actions.rateCurrentCard("again", decks, now);
      expect(useStudyStore.getState().progress.words.chan?.state).toBe(
        "learning",
      );
      // Missed card is re-inserted into the current session queue
      expect(useStudyStore.getState().queue).toEqual(["baan", "chan"]);

      actions.undoLastRating();
      expect(useStudyStore.getState().progress.words.chan).toBeUndefined();
      expect(useStudyStore.getState().queue).toEqual(["chan", "baan"]);
    });

    it("does not rewrite localStorage when only ephemeral reveal state moves", () => {
      const actions = useStudyStore.getState().actions;
      actions.ensureSession(decks);

      const setItemSpy = vi.spyOn(window.localStorage, "setItem");
      actions.revealCard();

      expect(setItemSpy).not.toHaveBeenCalled();
    });

    it("resets only the active mode when category is all", () => {
      const actions = useStudyStore.getState().actions;
      const now = new Date("2026-03-11T10:00:00.000Z");

      actions.ensureSession(decks, now);
      actions.rateCurrentCard("known", decks, now);
      actions.selectMode("conversation", decks, now);
      actions.rateCurrentCard("known", decks, now);

      actions.resetActiveScope(decks, now);

      expect(useStudyStore.getState().progress.conversation).toEqual({});
      expect(useStudyStore.getState().progress.words.chan?.state).toBe(
        "mastered",
      );
    });

    it("exports and imports progress backups cleanly", () => {
      const actions = useStudyStore.getState().actions;
      const now = new Date("2026-03-11T10:00:00.000Z");

      actions.ensureSession(decks, now);
      actions.rateCurrentCard("known", decks, now);
      actions.updatePreferences({ fontStyle: "loopless", playbackRate: 0.75 });

      const exported = actions.exportProgressJson();
      actions.resetActiveScope(decks, now);
      expect(useStudyStore.getState().progress.words).toEqual({});

      const result = actions.importProgressJson(exported, decks, now);
      expect(result).toEqual({ ok: true });
      expect(useStudyStore.getState().progress.words.chan?.state).toBe(
        "mastered",
      );
      expect(useStudyStore.getState().preferences.fontStyle).toBe("loopless");
      expect(useStudyStore.getState().preferences.playbackRate).toBe(0.75);
    });
  });
});
