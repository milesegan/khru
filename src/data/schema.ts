import type {
  ConsonantClass,
  StudyEntry,
  StudyExample,
  SyllableBreakdown,
  ToneMarkName,
  ToneName,
  WordToken,
} from "../types";

const TONE_NAMES = new Set<ToneName>([
  "mid",
  "low",
  "falling",
  "high",
  "rising",
]);
const CONSONANT_CLASSES = new Set<ConsonantClass>(["mid", "high", "low"]);
const TONE_MARKS = new Set<ToneMarkName>(["ek", "tho", "tri", "chattawa"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isSyllableBreakdown(
  value: unknown,
): value is SyllableBreakdown {
  if (!isRecord(value)) return false;
  if (typeof value.thai !== "string") return false;
  if (typeof value.roman !== "string") return false;
  if (
    typeof value.tone !== "string" ||
    !TONE_NAMES.has(value.tone as ToneName)
  ) {
    return false;
  }
  if (
    value.consonantClass !== undefined &&
    (typeof value.consonantClass !== "string" ||
      !CONSONANT_CLASSES.has(value.consonantClass as ConsonantClass))
  ) {
    return false;
  }
  if (
    value.ending !== undefined &&
    value.ending !== "live" &&
    value.ending !== "dead"
  ) {
    return false;
  }
  if (
    value.vowelLength !== undefined &&
    value.vowelLength !== "short" &&
    value.vowelLength !== "long"
  ) {
    return false;
  }
  if (
    value.toneMark !== undefined &&
    (typeof value.toneMark !== "string" ||
      !TONE_MARKS.has(value.toneMark as ToneMarkName))
  ) {
    return false;
  }
  if (
    value.inheritedClass !== undefined &&
    (typeof value.inheritedClass !== "string" ||
      !CONSONANT_CLASSES.has(value.inheritedClass as ConsonantClass))
  ) {
    return false;
  }
  if (value.irregular !== undefined && typeof value.irregular !== "boolean") {
    return false;
  }
  return true;
}

export function isWordToken(value: unknown): value is WordToken {
  if (!isRecord(value)) return false;
  if (typeof value.text !== "string" || value.text.length === 0) return false;
  if (value.wordId !== undefined && typeof value.wordId !== "string") {
    return false;
  }
  return true;
}

export function isStudyExample(value: unknown): value is StudyExample {
  if (!isRecord(value)) return false;
  if (typeof value.thai !== "string" || value.thai.length === 0) return false;
  if (typeof value.transliteration !== "string") return false;
  if (typeof value.meaning !== "string" || value.meaning.length === 0) {
    return false;
  }
  if (
    value.conversationId !== undefined &&
    typeof value.conversationId !== "string"
  ) {
    return false;
  }
  if (
    value.tokens !== undefined &&
    (!Array.isArray(value.tokens) || !value.tokens.every(isWordToken))
  ) {
    return false;
  }
  return true;
}

export function isStudyEntry(value: unknown): value is StudyEntry {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || value.id.length === 0) return false;
  if (typeof value.thai !== "string" || value.thai.length === 0) return false;
  if (typeof value.transliteration !== "string") return false;
  if (typeof value.meaning !== "string" || value.meaning.length === 0) {
    return false;
  }
  if (typeof value.note !== "string") return false;
  if (
    typeof value.difficulty !== "number" ||
    !Number.isInteger(value.difficulty) ||
    value.difficulty < 1 ||
    value.difficulty > 5
  ) {
    return false;
  }
  if (
    !Array.isArray(value.tags) ||
    !value.tags.every((tag) => typeof tag === "string")
  ) {
    return false;
  }
  if (
    value.syllables !== undefined &&
    (!Array.isArray(value.syllables) ||
      !value.syllables.every(isSyllableBreakdown))
  ) {
    return false;
  }
  if (
    value.tokens !== undefined &&
    (!Array.isArray(value.tokens) || !value.tokens.every(isWordToken))
  ) {
    return false;
  }
  if (value.example !== undefined && !isStudyExample(value.example)) {
    return false;
  }
  return true;
}

export function validateDeck(entries: unknown, label: string): StudyEntry[] {
  if (!Array.isArray(entries)) {
    throw new Error(`${label} deck must be an array.`);
  }
  for (let index = 0; index < entries.length; index += 1) {
    if (!isStudyEntry(entries[index])) {
      throw new Error(`Invalid ${label} entry at index ${index}.`);
    }
  }
  return entries as StudyEntry[];
}
