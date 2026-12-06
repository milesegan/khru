import type { SyllableBreakdown, ToneMarkName, ToneName } from "../types";

const TONE_LABELS: Record<ToneName, { label: string; glyph: string }> = {
  mid: { label: "Mid", glyph: "─" },
  low: { label: "Low", glyph: "↘" },
  falling: { label: "Falling", glyph: "↷" },
  high: { label: "High", glyph: "↗" },
  rising: { label: "Rising", glyph: "◡" },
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
};

/**
 * Displays precomputed per-syllable Thai tone rules and consonant classes.
 */
export function SyllableDecode({ syllables }: SyllableDecodeProps) {
  if (syllables.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="syllable-decode"
      className="flex flex-wrap justify-center gap-2 pt-1"
    >
      {syllables.map((syllable, index) => {
        const toneInfo = TONE_LABELS[syllable.tone];
        const ruleText = describeRule(syllable);

        return (
          <div
            key={`${syllable.thai}-${syllable.roman}-${index}`}
            className="flex flex-col items-center gap-0.5 rounded-xl border border-edge/70 bg-surface px-2.5 py-1.5 text-center"
          >
            <div className="flex items-baseline gap-1.5">
              {syllable.thai && (
                <span className="text-base font-medium text-ink">
                  {syllable.thai}
                </span>
              )}
              {syllable.roman && (
                <span className="text-xs font-medium text-muted">
                  {syllable.roman}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-accent">
              <span aria-hidden="true">{toneInfo.glyph}</span>
              <span>{toneInfo.label}</span>
            </div>
            {ruleText && (
              <span className="text-[0.65rem] text-muted">{ruleText}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
