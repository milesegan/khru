export type StudyRating = "again" | "okay" | "known";

export type StudyMode = "words" | "conversation";

export type DrillMode = "read" | "listen";

export type ThaiFontStyle = "looped" | "loopless" | "mix";

export type ThemePreference = "system" | "light" | "dark";

export type ToneName = "mid" | "low" | "falling" | "high" | "rising";

export type ConsonantClass = "mid" | "high" | "low";

export type ToneMarkName = "ek" | "tho" | "tri" | "chattawa";

export type AgeStudyCategory =
  "age-6" | "age-7" | "age-8" | "age-9" | "age-10" | "age-11";

export type WordStudyCategory =
  | AgeStudyCategory
  | "all"
  | "basics"
  | "actions"
  | "describing"
  | "food"
  | "shopping"
  | "places"
  | "time"
  | "people"
  | "home"
  | "body"
  | "signs";

export type ConversationStudyCategory =
  | "all"
  | "greetings"
  | "courtesy"
  | "introductions"
  | "food"
  | "shopping"
  | "directions"
  | "needs"
  | "time";

export type StudyCategory = WordStudyCategory | ConversationStudyCategory;

export type SyllableBreakdown = {
  thai: string;
  roman: string;
  tone: ToneName;
  consonantClass?: ConsonantClass;
  ending?: "live" | "dead";
  vowelLength?: "short" | "long";
  toneMark?: ToneMarkName;
  inheritedClass?: ConsonantClass;
  irregular?: boolean;
};

export type WordToken = {
  text: string;
  wordId?: string;
};

export type StudyExample = {
  thai: string;
  transliteration: string;
  meaning: string;
  conversationId?: string;
  tokens?: WordToken[];
};

export type StudyEntry = {
  id: string;
  thai: string;
  transliteration: string;
  meaning: string;
  note: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  syllables?: SyllableBreakdown[];
  tokens?: WordToken[];
  example?: StudyExample;
};

export type CardLearningState = "learning" | "review" | "mastered";

export type StudyProgressEntry = {
  state: CardLearningState;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  lastRating: StudyRating | null;
  lastReviewedAt: string | null;
  dueAt: string | null;
  suspended?: boolean;
};

export type StudyDecks = Record<StudyMode, StudyEntry[]>;

/**
 * Sparse map of reviewed/suspended card progress per mode.
 * Unseen cards are omitted and derive default state on read.
 */
export type StudyProgress = Record<
  StudyMode,
  Record<string, StudyProgressEntry>
>;

export type StudyPreferences = {
  drillMode: DrillMode;
  fontStyle: ThaiFontStyle;
  playbackRate: 0.75 | 1;
  autoPlayOnReveal: boolean;
  showDecodeByDefault: boolean;
};

export type AudioManifest = {
  words: Record<string, string>;
  conversation: Record<string, string>;
  examples: Record<string, string>;
  ui: Record<string, string>;
};

export type AudioTimings = {
  conversation: Record<string, number[]>;
  examples: Record<string, number[]>;
};
