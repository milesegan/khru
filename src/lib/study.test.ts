import { describe, expect, it } from "vitest";
import {
  applyRating,
  buildSessionQueue,
  createEmptyProgress,
  formatIntervalLabel,
  getCategorySummary,
  isDueEntry,
  isMasteredEntry,
  matchesCategory,
  migrateProgressToSparse,
  resetProgressForItemIds,
  searchStudyItems,
  setCardSuspended,
} from "./study";
import type { StudyDecks, StudyEntry } from "../types";

const decks: StudyDecks = {
  words: [
    {
      id: "chan",
      thai: "ฉัน",
      transliteration: "chǎn",
      meaning: "I; me",
      note: "Test note",
      difficulty: 1,
      tags: ["pronoun"],
    },
    {
      id: "baan",
      thai: "บ้าน",
      transliteration: "bâan",
      meaning: "house",
      note: "Test note",
      difficulty: 2,
      tags: ["place"],
    },
    {
      id: "poet",
      thai: "เปิด",
      transliteration: "pòet",
      meaning: "open",
      note: "Test note",
      difficulty: 3,
      tags: ["sign"],
    },
  ],
  conversation: [
    {
      id: "conv-sawasdee",
      thai: "สวัสดีครับ",
      transliteration: "sà-wàt-di khráp",
      meaning: "Hello.",
      note: "Test note",
      difficulty: 1,
      tags: ["greetings"],
    },
    {
      id: "conv-ton-ni-ki-mong",
      thai: "ตอนนี้กี่โมง",
      transliteration: "ton ní kìi mong",
      meaning: "What time is it now?",
      note: "Test note",
      difficulty: 2,
      tags: ["time"],
    },
  ],
};

describe("study helpers", () => {
  it("stores progress sparsely with only reviewed items", () => {
    const empty = createEmptyProgress();
    expect(empty).toEqual({ words: {}, conversation: {} });

    const now = new Date("2026-03-11T10:00:00.000Z");
    const afterRate = applyRating(empty, "words", "chan", "okay", now);

    expect(Object.keys(afterRate.words)).toEqual(["chan"]);
    expect(Object.keys(afterRate.conversation)).toEqual([]);
  });

  it("schedules Easy/known cards for future spaced review instead of hiding them forever", () => {
    const now = new Date("2026-03-11T10:00:00.000Z");
    const afterKnown = applyRating(
      createEmptyProgress(),
      "words",
      "chan",
      "known",
      now,
    );

    expect(isMasteredEntry(afterKnown.words.chan)).toBe(true);
    expect(isDueEntry(afterKnown.words.chan, now)).toBe(false);

    // Not due immediately
    expect(
      buildSessionQueue(decks.words, afterKnown, "words", "all", {
        now,
        random: () => 0.999,
      }),
    ).not.toContain("chan");

    // Returns to the queue once its 4-day interval elapses
    const fiveDaysLater = new Date("2026-03-16T10:00:00.000Z");
    expect(isDueEntry(afterKnown.words.chan, fiveDaysLater)).toBe(true);
    expect(
      buildSessionQueue(decks.words, afterKnown, "words", "all", {
        now: fiveDaysLater,
        random: () => 0.999,
      })[0],
    ).toBe("chan");
  });

  it("introduces unseen cards progressively by difficulty", () => {
    const queue = buildSessionQueue(
      [...decks.words].reverse(),
      createEmptyProgress(),
      "words",
      "all",
      { random: () => 0.5 },
    );

    expect(queue).toEqual(["chan", "baan", "poet"]);
  });

  it("grows review intervals on repeated okay ratings and formats preview labels", () => {
    const t0 = new Date("2026-03-11T10:00:00.000Z");
    expect(formatIntervalLabel(undefined, "again")).toBe("5m");
    expect(formatIntervalLabel(undefined, "okay")).toBe("12h");
    expect(formatIntervalLabel(undefined, "known")).toBe("4d");

    const p1 = applyRating(createEmptyProgress(), "words", "chan", "okay", t0);
    expect(p1.words.chan.intervalDays).toBe(0.5);
    expect(p1.words.chan.state).toBe("review");

    const p2 = applyRating(
      p1,
      "words",
      "chan",
      "okay",
      new Date("2026-03-12T10:00:00.000Z"),
    );
    expect(p2.words.chan.intervalDays).toBe(2);

    const p3 = applyRating(
      p2,
      "words",
      "chan",
      "okay",
      new Date("2026-03-14T10:00:00.000Z"),
    );
    expect(p3.words.chan.intervalDays).toBeGreaterThanOrEqual(5);
  });

  it("supports diacritic-insensitive search across Thai, transliteration, and meaning", () => {
    expect(
      searchStudyItems(decks.conversation, "Hello").map((i) => i.id),
    ).toEqual(["conv-sawasdee"]);
    expect(searchStudyItems(decks.words, "chan").map((i) => i.id)).toEqual([
      "chan",
    ]);
    expect(searchStudyItems(decks.words, "chǎn").map((i) => i.id)).toEqual([
      "chan",
    ]);
    expect(searchStudyItems(decks.words, "ฉัน").map((i) => i.id)).toEqual([
      "chan",
    ]);
  });

  it("matches conversation categories against the active mode config", () => {
    const greeting = decks.conversation[0] as StudyEntry;
    const timeQuestion = decks.conversation[1] as StudyEntry;

    expect(matchesCategory(greeting, "conversation", "greetings")).toBe(true);
    expect(matchesCategory(greeting, "conversation", "time")).toBe(false);
    expect(matchesCategory(timeQuestion, "conversation", "time")).toBe(true);
    expect(matchesCategory(timeQuestion, "conversation", "signs")).toBe(false);
  });

  it("includes upcoming cards only when practiceAhead is enabled", () => {
    const now = new Date("2026-03-11T10:00:00.000Z");
    const singleDeck = [decks.words[0]];
    const progress = applyRating(
      createEmptyProgress(),
      "words",
      "chan",
      "okay",
      now,
    );

    expect(
      buildSessionQueue(singleDeck, progress, "words", "all", { now }),
    ).toEqual([]);
    expect(
      buildSessionQueue(singleDeck, progress, "words", "all", {
        now,
        practiceAhead: true,
      }),
    ).toEqual(["chan"]);
  });

  it("excludes suspended cards from the queue and reports category summaries", () => {
    const now = new Date("2026-03-11T10:00:00.000Z");
    const rated = applyRating(
      createEmptyProgress(),
      "words",
      "chan",
      "known",
      now,
    );
    const suspended = setCardSuspended(rated, "words", "baan", true);

    expect(
      buildSessionQueue(decks.words, suspended, "words", "all", { now }),
    ).toEqual(["poet"]);

    const summary = getCategorySummary(
      decks.words,
      suspended,
      "words",
      "all",
      now,
    );
    expect(summary).toMatchObject({
      total: 3,
      mastered: 1,
      newCount: 1,
      suspended: 1,
      due: 0,
      reviewed: 2,
    });
  });

  it("resets only the requested ids in the active mode", () => {
    const now = new Date("2026-03-11T10:00:00.000Z");
    const p1 = applyRating(
      createEmptyProgress(),
      "words",
      "chan",
      "known",
      now,
    );
    const p2 = applyRating(p1, "conversation", "conv-sawasdee", "known", now);

    const afterReset = resetProgressForItemIds(p2, "conversation", [
      "conv-sawasdee",
    ]);

    expect(afterReset.words.chan?.state).toBe("mastered");
    expect(afterReset.conversation["conv-sawasdee"]).toBeUndefined();
  });

  it("migrates legacy dense progress into sparse SRS entries", () => {
    const sparse = migrateProgressToSparse({
      words: {
        chan: {
          familiarity: 2,
          exposureCount: 2,
          lastRating: "known",
          lastReviewedAt: "2026-01-01T00:00:00.000Z",
          dueAt: "2026-01-04T00:00:00.000Z",
        },
        baan: {
          familiarity: 0,
          exposureCount: 0,
          lastRating: null,
          lastReviewedAt: null,
          dueAt: null,
        },
      },
      conversation: {},
    });

    expect(Object.keys(sparse.words)).toEqual(["chan"]);
    expect(sparse.words.chan.state).toBe("mastered");
  });
});
