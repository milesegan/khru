import type { SyllableBreakdown, ToneMarkName, ToneName } from "../types";

const TONE_LABELS: Record<
  ToneName,
  { label: string; glyph: string; colorClass: string }
> = {
  mid: { label: "Mid", glyph: "─", colorClass: "text-tone-mid" },
  low: { label: "Low", glyph: "↘", colorClass: "text-tone-low" },
  falling: { label: "Falling", glyph: "↷", colorClass: "text-tone-falling" },
  high: { label: "High", glyph: "↗", colorClass: "text-tone-high" },
  rising: { label: "Rising", glyph: "◡", colorClass: "text-tone-rising" },
};

const TONE_MARK_LABELS: Record<ToneMarkName, string> = {
  ek: "mái èek",
  tho: "mái tho",
  tri: "mái tri",
  chattawa: "mái jàt-tà-wa",
};

function describeRule(syllable: SyllableBreakdown): string {
  if (syllable.irregular) {
    return "irregular spelling";
  }

  const parts: string[] = [];
  if (syllable.inheritedClass) {
    parts.push(`${syllable.inheritedClass} (leading)`);
  } else if (syllable.consonantClass) {
    parts.push(`${syllable.consonantClass} class`);
  }

  if (syllable.toneMark) {
    parts.push(TONE_MARK_LABELS[syllable.toneMark]);
  } else if (syllable.ending) {
    if (syllable.ending === "dead" && syllable.vowelLength) {
      parts.push(`${syllable.vowelLength} dead`);
    } else {
      parts.push(syllable.ending);
    }
  }

  return parts.join(" · ");
}

type SyllableDecodeProps = {
  syllables: SyllableBreakdown[];
  thaiFontClass?: string;
  page?: number;
};

/**
 * Displays precomputed per-syllable Thai tone rules and consonant classes.
 */
export function SyllableDecode({
  syllables,
  page = 0,
  thaiFontClass = "thai-font-looped",
}: SyllableDecodeProps) {
  if (syllables.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="syllable-decode"
      className="syllable-list flex flex-wrap justify-center gap-2 pt-0.5"
    >
      {syllables.map((syllable, index) => {
        const toneInfo = TONE_LABELS[syllable.tone];
        const ruleText = describeRule(syllable);

        return (
          <div
            data-current={Math.floor(index / 2) === page}
            key={`${syllable.thai}-${syllable.roman}-${index}`}
            className="studio-surface flex min-w-[7.5rem] flex-col items-center gap-0.5 rounded-xl border border-edge bg-surface px-3.5 py-2 text-center"
          >
            <div className="flex items-baseline gap-1.5">
              {syllable.thai && (
                <span
                  className={`text-xl font-normal leading-snug text-ink md:text-2xl ${thaiFontClass}`}
                >
                  {syllable.thai}
                </span>
              )}
              {syllable.roman && (
                <span className="font-mono text-sm font-medium text-muted">
                  {syllable.roman}
                </span>
              )}
            </div>
            <div
              className={`flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-[0.08em] ${toneInfo.colorClass}`}
            >
              <span aria-hidden="true">{toneInfo.glyph}</span>
              <span>{toneInfo.label}</span>
            </div>
            {ruleText && <span className="text-xs text-muted">{ruleText}</span>}
          </div>
        );
      })}
    </div>
  );
}
