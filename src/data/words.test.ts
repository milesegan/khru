import { describe, expect, it } from "vitest";
import audioManifest from "./audio-manifest.json";
import audioTimings from "./audio-timings.json";
import { AGE_VOCABULARY } from "./age-levels";
import { conversation } from "./conversation";
import { validateDeck } from "./schema";
import { words } from "./words";
import { getMatchingItems } from "../lib/study";
import type { AgeStudyCategory } from "../types";

function getDuplicateIds(ids: string[]) {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

describe("study datasets", () => {
  it("passes runtime schema validation for both JSON decks", () => {
    expect(validateDeck(words, "words")).toHaveLength(750);
    expect(validateDeck(conversation, "conversation")).toHaveLength(153);
  });

  it("includes precomputed syllable breakdowns for every card", () => {
    for (const item of [...words, ...conversation]) {
      expect(item.syllables?.length).toBeGreaterThan(0);
    }
  });

  it("links conversation tokens only to valid word deck ids", () => {
    const wordIds = new Set(words.map((item) => item.id));

    for (const item of conversation) {
      expect(item.tokens?.length).toBeGreaterThan(0);
      for (const token of item.tokens ?? []) {
        if (token.wordId) {
          expect(wordIds.has(token.wordId)).toBe(true);
        }
      }
    }
  });

  it("links examples to the intended meaning and the exact spoken sentence", () => {
    const byId = new Map(conversation.map((item) => [item.id, item]));
    for (const word of words) {
      const example = word.example!;
      expect(example.tokens, word.id).toContainEqual({
        text: word.thai,
        wordId: word.id,
      });
      if (example.conversationId) {
        const sentence = byId.get(example.conversationId);
        expect(sentence?.thai).toBe(example.thai);
        expect(sentence?.tokens).toEqual(example.tokens);
      }
    }
  });

  it("keeps highlight starts finite and strictly increasing", () => {
    for (const deck of [audioTimings.conversation, audioTimings.examples]) {
      for (const [id, times] of Object.entries(deck)) {
        expect(
          times.every(
            (t, i) =>
              Number.isFinite(t) && (i === 0 ? t >= 0 : t > times[i - 1]),
          ),
          id,
        ).toBe(true);
      }
    }
  });

  it("has content hashes and word timings for every card, example, and reward chime", () => {
    const manifest = audioManifest as {
      words: Record<string, string>;
      conversation: Record<string, string>;
      examples: Record<string, string>;
      ui: Record<string, string>;
    };
    const timings = audioTimings as {
      conversation: Record<string, number[]>;
      examples: Record<string, number[]>;
    };
    const conversationIds = new Set(conversation.map((item) => item.id));

    for (const item of words) {
      expect(manifest.words[item.id]).toMatch(/^[0-9a-f]{8}$/);
      expect(item.example).toBeDefined();
      expect(item.example?.thai).toContain(item.thai);
      expect(item.example?.tokens?.length).toBeGreaterThan(0);
      if (item.example?.conversationId) {
        expect(conversationIds.has(item.example.conversationId)).toBe(true);
        expect(timings.conversation[item.example.conversationId]).toHaveLength(
          item.example.tokens?.length ?? 0,
        );
      } else {
        expect(manifest.examples[item.id]).toMatch(/^[0-9a-f]{8}$/);
        expect(timings.examples[item.id]).toHaveLength(
          item.example?.tokens?.length ?? 0,
        );
      }
    }
    for (const item of conversation) {
      expect(manifest.conversation[item.id]).toMatch(/^[0-9a-f]{8}$/);
      expect(timings.conversation[item.id]).toHaveLength(
        item.tokens?.length ?? 0,
      );
    }
    expect(manifest.ui["reward-known"]).toMatch(/^[0-9a-f]{8}$/);
  });

  it.each<[AgeStudyCategory, number]>([
    ["age-6", 65],
    ["age-7", 62],
    ["age-8", 62],
    ["age-9", 50],
    ["age-10", 60],
    ["age-11", 50],
  ])("contains the complete %s study list exactly once", (category, count) => {
    const expectedWords = AGE_VOCABULARY[category];
    const categoryWords = getMatchingItems(words, "words", "", category);

    expect(expectedWords).toHaveLength(count);
    expect(new Set(expectedWords).size).toBe(count);
    expect(categoryWords.map((item) => item.thai).sort()).toEqual(
      [...expectedWords].sort(),
    );
    for (const item of categoryWords) {
      expect(item.transliteration.trim()).not.toBe("");
      expect(item.meaning.trim()).not.toBe("");
    }
  });

  it("keeps the 349 study-sheet words in separate age groups", () => {
    const ageWords = Object.values(AGE_VOCABULARY).flat();

    expect(ageWords).toHaveLength(349);
    expect(new Set(ageWords).size).toBe(349);
  });

  it("uses a unique id for every word entry", () => {
    expect(getDuplicateIds(words.map((word) => word.id))).toEqual([]);
  });

  it("uses a unique id for every conversation entry", () => {
    expect(getDuplicateIds(conversation.map((item) => item.id))).toEqual([]);
  });

  it("keeps ids unique across both decks", () => {
    const allIds = [...words, ...conversation].map((item) => item.id);

    expect(getDuplicateIds(allIds)).toEqual([]);
  });

  it("covers every topic category and avoids orphan non-age words", () => {
    const wordTopics = [
      "basics",
      "actions",
      "describing",
      "food",
      "shopping",
      "places",
      "time",
      "people",
      "home",
      "body",
      "signs",
    ] as const;
    for (const category of wordTopics) {
      expect(
        getMatchingItems(words, "words", "", category).length,
      ).toBeGreaterThanOrEqual(20);
    }

    const conversationTopics = [
      "greetings",
      "courtesy",
      "introductions",
      "food",
      "shopping",
      "directions",
      "needs",
      "time",
    ] as const;
    for (const category of conversationTopics) {
      expect(
        getMatchingItems(conversation, "conversation", "", category).length,
      ).toBeGreaterThanOrEqual(12);
    }

    const ageSet = new Set(Object.values(AGE_VOCABULARY).flat());
    for (const item of words) {
      if (ageSet.has(item.thai)) continue;
      const inAnyTopic = wordTopics.some(
        (category) =>
          getMatchingItems([item], "words", "", category).length > 0,
      );
      expect(inAnyTopic).toBe(true);
    }
  });
});
