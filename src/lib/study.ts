import type {
  ConversationStudyCategory,
  StudyCategory,
  StudyEntry,
  StudyMode,
  StudyProgress,
  StudyProgressEntry,
  StudyRating,
  WordStudyCategory,
} from "../types";

export const STUDY_MODE_OPTIONS: { value: StudyMode; label: string }[] = [
  { value: "words", label: "Words" },
  { value: "conversation", label: "Conversation" },
];

export type StudyCategoryOption = {
  value: StudyCategory;
  label: string;
  group?: "age" | "topic";
};

export const STUDY_CATEGORY_OPTIONS: Record<StudyMode, StudyCategoryOption[]> =
  {
    words: [
      { value: "all", label: "All words" },
      { value: "age-6", label: "Age 6", group: "age" },
      { value: "age-7", label: "Age 7", group: "age" },
      { value: "age-8", label: "Age 8", group: "age" },
      { value: "age-9", label: "Age 9", group: "age" },
      { value: "age-10", label: "Age 10", group: "age" },
      { value: "age-11", label: "Age 11", group: "age" },
      { value: "basics", label: "Essentials", group: "topic" },
      { value: "actions", label: "Actions", group: "topic" },
      { value: "describing", label: "Describing & feelings", group: "topic" },
      { value: "food", label: "Food & drink", group: "topic" },
      { value: "shopping", label: "Numbers & money", group: "topic" },
      { value: "places", label: "Places & directions", group: "topic" },
      { value: "time", label: "Time & calendar", group: "topic" },
      { value: "people", label: "People & family", group: "topic" },
      { value: "home", label: "Home & daily life", group: "topic" },
      { value: "body", label: "Body & health", group: "topic" },
      { value: "signs", label: "Signs", group: "topic" },
    ],
    conversation: [
      { value: "all", label: "All sentences" },
      { value: "greetings", label: "Greetings & small talk", group: "topic" },
      { value: "courtesy", label: "Courtesy & clarity", group: "topic" },
      { value: "introductions", label: "Introductions", group: "topic" },
      { value: "food", label: "Food & dining", group: "topic" },
      { value: "shopping", label: "Shopping & money", group: "topic" },
      { value: "directions", label: "Directions & travel", group: "topic" },
      { value: "needs", label: "Needs & health", group: "topic" },
      { value: "time", label: "Time & plans", group: "topic" },
    ],
  };

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const AGAIN_DELAY_MINUTES = 5;
const DEFAULT_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const MASTERED_INTERVAL_DAYS = 14;

const WORD_CATEGORY_TAGS: Record<
  Exclude<WordStudyCategory, "all">,
  string[]
> = {
  basics: [
    "pronoun",
    "greeting",
    "particle",
    "question",
    "pointer",
    "connector",
    "response",
    "politeness",
    "language",
  ],
  actions: ["verb"],
  describing: [
    "adjective",
    "adverb",
    "feeling",
    "quantifier",
    "color",
    "weather",
  ],
  food: ["food", "drink"],
  shopping: ["number", "money", "shopping"],
  places: ["place", "transport", "direction"],
  time: ["time", "calendar"],
  people: ["people", "family"],
  home: ["home", "object", "clothes", "technology"],
  body: ["body", "health"],
  signs: ["sign"],
  "age-6": ["age-6"],
  "age-7": ["age-7"],
  "age-8": ["age-8"],
  "age-9": ["age-9"],
  "age-10": ["age-10"],
  "age-11": ["age-11"],
};

const CONVERSATION_CATEGORY_TAGS: Record<
  Exclude<ConversationStudyCategory, "all">,
  string[]
> = {
  greetings: ["greetings"],
  courtesy: ["courtesy"],
  introductions: ["introductions"],
  food: ["food"],
  shopping: ["shopping"],
  directions: ["directions"],
  needs: ["needs"],
  time: ["time"],
};

const CATEGORY_TAGS_BY_MODE = {
  words: WORD_CATEGORY_TAGS,
  conversation: CONVERSATION_CATEGORY_TAGS,
} satisfies Record<StudyMode, Record<string, string[]>>;

export function normalizeSearchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function createEmptyProgress(): StudyProgress {
  return {
    words: {},
    conversation: {},
  };
}

export function createDefaultProgressEntry(): StudyProgressEntry {
  return {
    state: "learning",
    intervalDays: 0,
    ease: DEFAULT_EASE,
    reps: 0,
    lapses: 0,
    lastRating: null,
    lastReviewedAt: null,
    dueAt: null,
  };
}

export function getProgressEntry(
  progress: StudyProgress,
  mode: StudyMode,
  itemId: string,
): StudyProgressEntry | undefined {
  return progress[mode][itemId];
}

export function isSuspendedEntry(entry: StudyProgressEntry | undefined) {
  return entry?.suspended === true;
}

export function isMasteredEntry(entry: StudyProgressEntry | undefined) {
  return Boolean(entry && !entry.suspended && entry.state === "mastered");
}

export function isDueEntry(
  entry: StudyProgressEntry | undefined,
  now: Date = new Date(),
) {
  if (!entry || entry.suspended) {
    return false;
  }
  if (!entry.dueAt) {
    return true;
  }
  return new Date(entry.dueAt).getTime() <= now.getTime();
}

function roundEase(ease: number) {
  return Math.max(MIN_EASE, Math.min(MAX_EASE, Math.round(ease * 100) / 100));
}

export function computeNextEntry(
  current: StudyProgressEntry | undefined,
  rating: StudyRating,
  now: Date = new Date(),
): StudyProgressEntry {
  const base = current ?? createDefaultProgressEntry();

  if (rating === "again") {
    return {
      ...base,
      state: "learning",
      intervalDays: 0,
      ease: roundEase(base.ease - 0.2),
      reps: 0,
      lapses: base.reps > 0 || base.lastReviewedAt ? base.lapses + 1 : 0,
      lastRating: rating,
      lastReviewedAt: now.toISOString(),
      dueAt: new Date(
        now.getTime() + AGAIN_DELAY_MINUTES * MINUTE_MS,
      ).toISOString(),
      suspended: false,
    };
  }

  if (rating === "okay") {
    const nextReps = base.reps + 1;
    let intervalDays: number;

    if (base.reps === 0) {
      intervalDays = 0.5;
    } else if (base.reps === 1) {
      intervalDays = 2;
    } else {
      intervalDays = Math.min(
        180,
        Math.max(3, Math.round(Math.max(1, base.intervalDays) * base.ease)),
      );
    }

    return {
      ...base,
      state: intervalDays >= MASTERED_INTERVAL_DAYS ? "mastered" : "review",
      intervalDays,
      ease: roundEase(base.ease),
      reps: nextReps,
      lastRating: rating,
      lastReviewedAt: now.toISOString(),
      dueAt: new Date(now.getTime() + intervalDays * DAY_MS).toISOString(),
      suspended: false,
    };
  }

  // rating === "known" (Easy): longer interval + marks card mastered while still
  // scheduling future spaced reviews instead of hiding it forever.
  const nextReps = base.reps + 1;
  const intervalDays =
    base.reps === 0
      ? 4
      : Math.min(
          365,
          Math.max(
            7,
            Math.round(Math.max(2, base.intervalDays) * base.ease * 1.4),
          ),
        );

  return {
    ...base,
    state: "mastered",
    intervalDays,
    ease: roundEase(base.ease + 0.15),
    reps: nextReps,
    lastRating: rating,
    lastReviewedAt: now.toISOString(),
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS).toISOString(),
    suspended: false,
  };
}

export function formatIntervalLabel(
  current: StudyProgressEntry | undefined,
  rating: StudyRating,
): string {
  if (rating === "again") {
    return `${AGAIN_DELAY_MINUTES}m`;
  }

  const next = computeNextEntry(current, rating, new Date(0));
  if (next.intervalDays < 1) {
    return `${Math.round(next.intervalDays * 24)}h`;
  }
  return `${next.intervalDays}d`;
}

export function applyRating(
  progress: StudyProgress,
  mode: StudyMode,
  itemId: string,
  rating: StudyRating,
  now: Date = new Date(),
): StudyProgress {
  const nextEntry = computeNextEntry(progress[mode][itemId], rating, now);

  return {
    ...progress,
    [mode]: {
      ...progress[mode],
      [itemId]: nextEntry,
    },
  };
}

export function setCardSuspended(
  progress: StudyProgress,
  mode: StudyMode,
  itemId: string,
  suspended: boolean,
): StudyProgress {
  const existing = progress[mode][itemId];

  if (!suspended && !existing) {
    return progress;
  }

  if (!suspended && existing && !existing.lastReviewedAt) {
    const nextModeProgress = { ...progress[mode] };
    delete nextModeProgress[itemId];
    return {
      ...progress,
      [mode]: nextModeProgress,
    };
  }

  return {
    ...progress,
    [mode]: {
      ...progress[mode],
      [itemId]: {
        ...(existing ?? createDefaultProgressEntry()),
        suspended,
      },
    },
  };
}

export function resetProgressForItemIds(
  progress: StudyProgress,
  mode: StudyMode,
  itemIds: string[],
): StudyProgress {
  if (itemIds.length === 0) {
    return progress;
  }

  const resetIds = new Set(itemIds);
  const nextModeProgress: Record<string, StudyProgressEntry> = {};

  for (const [itemId, entry] of Object.entries(progress[mode])) {
    if (!resetIds.has(itemId)) {
      nextModeProgress[itemId] = entry;
    }
  }

  return {
    ...progress,
    [mode]: nextModeProgress,
  };
}

export function matchesCategory(
  item: StudyEntry,
  mode: StudyMode,
  category: StudyCategory,
) {
  if (category === "all") {
    return true;
  }

  const categoryTags = (
    CATEGORY_TAGS_BY_MODE[mode] as Record<string, string[]>
  )[category];
  return categoryTags
    ? categoryTags.some((tag: string) => item.tags.includes(tag))
    : false;
}

export function getMatchingItems(
  items: StudyEntry[],
  mode: StudyMode,
  query = "",
  category: StudyCategory = "all",
): StudyEntry[] {
  const normalized = normalizeSearchText(query.trim());

  return items.filter((item) => {
    const haystack = `${item.thai} ${item.transliteration} ${item.meaning}`;
    const matchesQuery =
      !normalized || normalizeSearchText(haystack).includes(normalized);
    return matchesQuery && matchesCategory(item, mode, category);
  });
}

export function searchStudyItems(
  items: StudyEntry[],
  query: string,
): StudyEntry[] {
  const normalized = normalizeSearchText(query.trim());
  if (!normalized) {
    return items;
  }

  return items.filter((item) => {
    const haystack = `${item.thai} ${item.transliteration} ${item.meaning} ${item.note}`;
    return normalizeSearchText(haystack).includes(normalized);
  });
}

function shuffleInPlace<T>(array: T[], random: () => number): T[] {
  for (let index = array.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = array[index];
    array[index] = array[swapIndex];
    array[swapIndex] = current;
  }
  return array;
}

export type SessionQueueOptions = {
  now?: Date;
  practiceAhead?: boolean;
  random?: () => number;
};

/**
 * Builds a deterministic session queue of item IDs once per session transition:
 *   1. Due cards (learning cards first, then most overdue)
 *   2. New cards ordered progressively by difficulty (1 -> 5), shuffled within each tier
 *   3. Upcoming cards (only when `practiceAhead` is enabled), soonest due first
 */
export function buildSessionQueue(
  items: StudyEntry[],
  progress: StudyProgress,
  mode: StudyMode,
  category: StudyCategory = "all",
  options: SessionQueueOptions = {},
): string[] {
  const {
    now = new Date(),
    practiceAhead = false,
    random = Math.random,
  } = options;
  const nowMs = now.getTime();
  const matching = getMatchingItems(items, mode, "", category);

  const due: { item: StudyEntry; entry: StudyProgressEntry; dueMs: number }[] =
    [];
  const unseen: StudyEntry[] = [];
  const upcoming: { item: StudyEntry; dueMs: number }[] = [];

  for (const item of matching) {
    const entry = progress[mode][item.id];
    if (isSuspendedEntry(entry)) {
      continue;
    }

    if (!entry) {
      unseen.push(item);
      continue;
    }

    const dueMs = entry.dueAt
      ? new Date(entry.dueAt).getTime()
      : Number.NEGATIVE_INFINITY;

    if (dueMs <= nowMs) {
      due.push({ item, entry, dueMs });
    } else if (practiceAhead) {
      upcoming.push({ item, dueMs });
    }
  }

  due.sort((a, b) => {
    const aLearning = a.entry.state === "learning" ? 0 : 1;
    const bLearning = b.entry.state === "learning" ? 0 : 1;
    if (aLearning !== bLearning) return aLearning - bLearning;
    if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
    if (a.entry.ease !== b.entry.ease) return a.entry.ease - b.entry.ease;
    return a.item.thai.localeCompare(b.item.thai);
  });

  // Introduce unseen cards progressively from difficulty 1 to 5, shuffling within each tier.
  const newOrdered: StudyEntry[] = [];
  for (let diff = 1; diff <= 5; diff += 1) {
    const tier = unseen.filter((item) => item.difficulty === diff);
    shuffleInPlace(tier, random);
    newOrdered.push(...tier);
  }

  upcoming.sort((a, b) => {
    if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
    return a.item.thai.localeCompare(b.item.thai);
  });

  return [
    ...due.map(({ item }) => item.id),
    ...newOrdered.map((item) => item.id),
    ...upcoming.map(({ item }) => item.id),
  ];
}

export type CategorySummary = {
  total: number;
  due: number;
  newCount: number;
  learning: number;
  mastered: number;
  suspended: number;
  reviewed: number;
};

export function getCategorySummary(
  items: StudyEntry[],
  progress: StudyProgress,
  mode: StudyMode,
  category: StudyCategory = "all",
  now: Date = new Date(),
): CategorySummary {
  const matching = getMatchingItems(items, mode, "", category);
  let due = 0;
  let newCount = 0;
  let learning = 0;
  let mastered = 0;
  let suspended = 0;
  let reviewed = 0;

  for (const item of matching) {
    const entry = progress[mode][item.id];
    if (!entry) {
      newCount += 1;
      continue;
    }

    reviewed += 1;
    if (entry.suspended) {
      suspended += 1;
      continue;
    }

    if (entry.state === "mastered") {
      mastered += 1;
    } else if (entry.state === "learning") {
      learning += 1;
    }

    if (isDueEntry(entry, now)) {
      due += 1;
    }
  }

  return {
    total: matching.length,
    due,
    newCount,
    learning,
    mastered,
    suspended,
    reviewed,
  };
}

type LegacyProgressEntry = {
  familiarity?: number;
  exposureCount?: number;
  lastRating?: StudyRating | null;
  lastReviewedAt?: string | null;
  dueAt?: string | null;
  state?: StudyProgressEntry["state"];
  intervalDays?: number;
  ease?: number;
  reps?: number;
  lapses?: number;
  suspended?: boolean;
};

/**
 * Converts a legacy v1/v2 progress map (which stored dense unreviewed records)
 * into the sparse SRS format, discarding unreviewed zero-exposure entries.
 */
export function migrateProgressToSparse(
  raw:
    | Partial<Record<StudyMode, Record<string, LegacyProgressEntry>>>
    | null
    | undefined,
): StudyProgress {
  const result = createEmptyProgress();
  if (!raw || typeof raw !== "object") {
    return result;
  }

  for (const mode of ["words", "conversation"] as const) {
    const bucket = raw[mode];
    if (!bucket || typeof bucket !== "object") {
      continue;
    }

    for (const [itemId, entry] of Object.entries(bucket)) {
      if (!entry || typeof entry !== "object") {
        continue;
      }

      // Already in the v2 SRS shape
      if (typeof entry.state === "string" && typeof entry.ease === "number") {
        if (entry.lastReviewedAt || entry.suspended) {
          result[mode][itemId] = {
            state: entry.state,
            intervalDays:
              typeof entry.intervalDays === "number" ? entry.intervalDays : 0,
            ease: roundEase(entry.ease),
            reps: typeof entry.reps === "number" ? entry.reps : 0,
            lapses: typeof entry.lapses === "number" ? entry.lapses : 0,
            lastRating: entry.lastRating ?? null,
            lastReviewedAt: entry.lastReviewedAt ?? null,
            dueAt: entry.dueAt ?? null,
            ...(entry.suspended ? { suspended: true } : {}),
          };
        }
        continue;
      }

      // Legacy shape: skip untouched dense entries
      const exposure = entry.exposureCount ?? 0;
      if (exposure === 0 && !entry.lastRating && !entry.lastReviewedAt) {
        continue;
      }

      const lastRating = entry.lastRating ?? null;
      const familiarity = entry.familiarity ?? 0;
      const intervalDays =
        lastRating === "known" ? 4 : lastRating === "okay" ? 1 : 0;

      result[mode][itemId] = {
        state:
          lastRating === "known"
            ? "mastered"
            : lastRating === "okay"
              ? "review"
              : "learning",
        intervalDays,
        ease: roundEase(DEFAULT_EASE + (familiarity - 2) * 0.1),
        reps: lastRating === "again" ? 0 : Math.max(1, exposure),
        lapses: lastRating === "again" ? 1 : 0,
        lastRating,
        lastReviewedAt: entry.lastReviewedAt ?? null,
        dueAt: entry.dueAt ?? null,
      };
    }
  }

  return result;
}
