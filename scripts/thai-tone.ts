import type {
  ConsonantClass,
  SyllableBreakdown,
  ToneMarkName,
  ToneName,
} from "../src/types.ts";

type SyllablePattern = {
  long?: boolean;
  live?: boolean | null;
  implied?: boolean;
  bare?: boolean;
};

type SyllableSpan = {
  start: number;
  end: number;
  text: string;
  meta: SyllablePattern;
  marks?: string[];
  displayText?: string;
  inheritedClass?: ConsonantClass;
};

type SyllableParse = {
  spans: SyllableSpan[];
  cost: number;
};

type DerivedTone = {
  tone: ToneName | null;
  effClass?: ConsonantClass;
  live?: boolean;
  longVowel?: boolean;
  mark?: ToneMarkName | null;
  final?: string | null;
};

// Derives the tone of a Thai syllable from its spelling.
//
// Thai writes tone into the script: the class of the initial consonant, any
// tone mark, the vowel length, and whether the syllable is live or dead
// together determine the tone. This module implements those rules so the
// romanised tone marks in src/data can be generated and checked rather than
// hand-authored.
//
// Covered here: consonant classes, the four tone marks, live/dead syllables,
// initial clusters, ห/อ leading consonants, อักษรนำ class inheritance, and
// karan (์) silencing. Not covered: words whose spoken form departs from the
// spelling (loanwords, และ-style irregulars) — list those in IRREGULARS.

const MID = new Set([..."กจฎฏดตบปอ"]);
const HIGH = new Set([..."ขฃฉฐถผฝศษสห"]);

const TONE_NAMES: Partial<Record<string, ToneMarkName>> = {
  "่": "ek",
  "้": "tho",
  "๊": "tri",
  "๋": "chattawa",
};

const SONORANT_FINALS = new Set([..."งญณนมยรลฬว"]);
const STOP_FINALS = new Set([..."กขคฆจชซฌฎฏฐฑฒดตถทธศษสบปพฟภ"]);
const H_LEADABLE = new Set([..."งญนมยรลว"]);
const CLUSTERS = new Set([
  "กร",
  "กล",
  "กว",
  "ขร",
  "ขล",
  "ขว",
  "คร",
  "คล",
  "คว",
  "ตร",
  "ปร",
  "ปล",
  "ผล",
  "พร",
  "พล",
  "บร",
  "บล",
  "ดร",
  "ฟร",
  "ฟล",
  "ทร",
  "จร",
  "ซร",
  "สร",
  "ศร",
]);
const isCluster = (a: string, b: string) => CLUSTERS.has(a + b);

// \u0e4c is karan, which silences the consonant it sits on.
const THAI_KARAN_RE =
  /[\u0e01-\u0e2e][\u0e30-\u0e39\u0e47]?[\u0e48-\u0e4b]?\u0e4c/g;
// A syllable takes only one final consonant; a second one is silent.
// Exclude the diphthong vowel glides ีย (เ-ียC) and ือ (เ-ือC).
const THAI_DOUBLE_FINAL_RE =
  /(?:[\u0e30-\u0e34\u0e36\u0e38-\u0e39\u0e47][\u0e01-\u0e2e]|\u0e35(?!ย)[\u0e01-\u0e2e]|\u0e37(?!อ)[\u0e01-\u0e2e])[\u0e01-\u0e2e]$/u;

const isConsonant = (c: string) => c >= "ก" && c <= "ฮ";
export function consonantClass(c: string): ConsonantClass {
  if (MID.has(c)) return "mid";
  if (HIGH.has(c)) return "high";
  return "low";
}

const C = "[ก-ฮ]";
// initial: ห-lead, true cluster, or bare consonant
const INIT = `(?:ห[${[...H_LEADABLE].join("")}]|อย|${[...CLUSTERS].join("|")}|${C})`;
const VALID_FINALS = "กขคฆงจชซฌฎฏฐฑฒดตถทธศษสญณนรลฬมยวบปพฟภ";
const BINDING = "ะาำิีึืุูั็";
// a final must not be followed by a vowel sign that binds it forward as an initial
const CLUSTER_LOOKAHEAD = [...CLUSTERS]
  .map((c) => c[0] + "(?=" + c[1] + ")")
  .join("|");
const F = `(?:(?!${CLUSTER_LOOKAHEAD})[${VALID_FINALS}](?![${BINDING}]))`;

// Ordered longest-first. Each entry: [regex source, {long, live?}]
// `live: null` means "decide from the final consonant".
const PATTERNS: [string, SyllablePattern][] = [
  [`เ${INIT}ียะ`, { long: false, live: false }],
  [`เ${INIT}ือะ`, { long: false, live: false }],
  [`เ${INIT}ีย${F}?`, { long: true }],
  [`เ${INIT}ือ${F}?`, { long: true }],
  [`เ${INIT}อะ`, { long: false, live: false }],
  [`เ${INIT}อ${F}?`, { long: true }],
  [`เ${INIT}าะ`, { long: false, live: false }],
  [`เ${INIT}ิ${F}?`, { long: true }],
  [`เ${INIT}็${F}`, { long: false }],
  [`เ${INIT}า`, { long: false, live: true }], // -ao, live
  [`เ${INIT}ะ`, { long: false, live: false }],
  [`เ${INIT}${F}?`, { long: true }],
  [`แ${INIT}็${F}`, { long: false }],
  [`แ${INIT}ะ`, { long: false, live: false }],
  [`แ${INIT}${F}?`, { long: true }],
  [`โ${INIT}ะ`, { long: false, live: false }],
  [`โ${INIT}${F}?`, { long: true }],
  [`ใ${INIT}`, { long: false, live: true }],
  [`ไ${INIT}ย`, { long: false, live: true }],
  [`ไ${INIT}`, { long: false, live: true }],
  [`${INIT}ือ${F}?`, { long: true }],
  [`${INIT}ัวะ`, { long: false, live: false }],
  [`${INIT}ัว${F}?`, { long: true }],
  [`${INIT}ำ`, { long: false, live: true }],
  [`${INIT}ั${F}`, { long: false }],
  [`${INIT}็${F}?`, { long: false }],
  [`${INIT}[ีืานูึิุ]ย${F}`, { long: true }],
  [`${INIT}[ีืู]${F}?`, { long: true }],
  [`${INIT}[ิึุ]${F}?`, { long: false }],
  [`${INIT}า${F}?`, { long: true }],
  [`${INIT}ะ`, { long: false, live: false }],
  [`${INIT}อ${F}?`, { long: true }],
  [`${INIT}ว${F}`, { long: true }],
  [`${INIT}ฤ`, { long: false }],
  [`${INIT}${F}`, { long: false, implied: true }], // implied vowel, e.g. คน ผม
  [`${INIT}`, { long: false, live: false, bare: true }],
];
const COMPILED: [RegExp, SyllablePattern, boolean][] = PATTERNS.map(
  ([src, meta]) => [
    new RegExp("^" + src),
    meta,
    src.endsWith("?"), // optional final -> also try the parse without it
  ],
);

// Resolve ambiguous boundaries before applying the regular tone rules.
const readingBreaks = new Map([
  ["ที่จอดรถ", "ที่ จอด รถ"],
  ["ยินดีที่ได้รู้จัก", "ยินดี ที่ ได้ รู้จัก"],
  ["ฉันแพ้ถั่วลิสง", "ฉัน แพ้ ถั่ว ลิ สง"],
]);

/**
 * Segment Thai text into syllables. Tone marks are stripped before matching
 * and re-attached afterwards, so patterns stay readable.
 */
export function segmentSyllables(thai: string): SyllableSpan[] {
  const results: SyllableSpan[] = [];
  const reading = readingBreaks.get(thai) ?? thai;
  for (const chunk of reading.split(/[\s\u200b]+/).filter(Boolean)) {
    // Track each character's original index in `chunk` so display slices retain
    // tone marks, karan (์), silent finals, and ๆ without altering tone rules.
    const kept = [];
    const karanRanges: [number, number][] = [];
    for (const match of chunk.matchAll(THAI_KARAN_RE)) {
      if (match.index !== undefined) {
        karanRanges.push([match.index, match.index + match[0].length]);
      }
    }

    const isDroppedKaran = (idx: number) =>
      karanRanges.some(([start, end]) => idx >= start && idx < end);

    for (let idx = 0; idx < chunk.length; idx += 1) {
      const ch = chunk[idx];
      if (ch === "ๆ" || isDroppedKaran(idx)) continue;
      kept.push({ ch, origIdx: idx });
    }

    const keptText = kept.map((entry) => entry.ch).join("");
    if (THAI_DOUBLE_FINAL_RE.test(keptText) && kept.length >= 3) {
      kept.pop();
    }

    const marks: [number, string][] = [];
    let bare = "";
    const origIndexes = [];
    for (const { ch, origIdx } of kept) {
      if (TONE_NAMES[ch]) {
        marks.push([bare.length, ch]);
      } else {
        bare += ch;
        origIndexes.push(origIdx);
      }
    }

    // Search all parses, preferring those that rely least on implied vowels.
    const memo = new Map<number, SyllableParse | null>();
    function parse(i: number): SyllableParse | null {
      if (i >= bare.length) return { spans: [], cost: 0 };
      if (memo.has(i)) return memo.get(i) ?? null;
      let best: SyllableParse | null = null;
      const consider = (text: string, meta: SyllablePattern, extra = 0) => {
        if (!text) return;
        const rest = parse(i + text.length);
        if (!rest) return;
        const isLeadingLead =
          meta.bare &&
          text.length === 1 &&
          consonantClass(text[0]) !== "low" &&
          H_LEADABLE.has(bare[i + 1]);
        const own = isLeadingLead ? 9 : meta.bare ? 10 : meta.implied ? 3 : 0;
        const cost = own + extra + rest.cost + 1; // +1 mildly prefers fewer syllables
        if (!best || cost < best.cost) {
          best = {
            spans: [
              { start: i, end: i + text.length, text, meta },
              ...rest.spans,
            ],
            cost,
          };
        }
      };
      for (const [re, meta, optFinal] of COMPILED) {
        const m = re.exec(bare.slice(i));
        if (!m || !m[0]) continue;
        consider(m[0], meta);
        // the optional final is matched greedily; also try releasing it
        if (optFinal && isConsonant(m[0][m[0].length - 1])) {
          consider(m[0].slice(0, -1), meta);
        }
      }
      // last resort: consume one character so a hard word degrades locally
      if (!best) consider(bare[i], { bare: true }, 20);
      memo.set(i, best);
      return best;
    }
    const parsed = parse(0);
    const spans = parsed ? parsed.spans : [];

    // Re-attach tone marks and map each span back to its original display slice.
    for (let idx = 0; idx < spans.length; idx += 1) {
      const span = spans[idx];
      span.marks = marks
        .filter(([pos]) => pos > span.start && pos <= span.end)
        .map(([, ch]) => ch);
      const sliceStart = origIndexes[span.start] ?? 0;
      const sliceEnd =
        idx < spans.length - 1
          ? (origIndexes[spans[idx + 1].start] ?? chunk.length)
          : chunk.length;
      span.displayText = chunk.slice(sliceStart, sliceEnd);
    }
    // อักษรนำ: a bare high/mid consonant lends its class to the next syllable
    // when that syllable starts with a low-class sonorant (e.g. สวัสดี, ขนม).
    for (let k = 0; k < spans.length - 1; k += 1) {
      const lead = spans[k];
      const next = spans[k + 1];
      const leadChars = [...lead.text].filter(isConsonant);
      if (!lead.meta.bare || leadChars.length !== 1) continue;
      if (lead.marks && lead.marks.length) continue;
      const leadClass = consonantClass(leadChars[0]);
      if (leadClass === "low") continue;
      const nextInitial = [...next.text].filter(isConsonant)[0];
      if (!nextInitial || !H_LEADABLE.has(nextInitial)) continue;
      if (consonantClass(nextInitial) !== "low") continue;
      next.inheritedClass = leadClass;
    }

    results.push(...spans);
  }
  return results;
}

/** Derive the tone of one segmented syllable span. */
export function deriveTone(span: SyllableSpan): DerivedTone {
  const { text, meta, marks = [], inheritedClass } = span;
  const chars = [...text];
  const consonants = chars.filter(isConsonant);
  if (!consonants.length) return { tone: null };

  // effective class of the initial
  let effClass: ConsonantClass;
  let initialLen = 1;
  const [c0, c1] = consonants;
  if (c0 === "ห" && c1 && H_LEADABLE.has(c1) && text.includes(`ห${c1}`)) {
    effClass = "high";
    initialLen = 2;
  } else if (c0 === "อ" && c1 === "ย" && text.includes("อย")) {
    effClass = "mid";
    initialLen = 2;
  } else if (c1 && isCluster(c0, c1) && !meta.bare) {
    effClass = consonantClass(c0);
    initialLen = 2;
  } else effClass = inheritedClass ?? consonantClass(c0);

  const mark = marks.length ? TONE_NAMES[marks[marks.length - 1]] : null;

  // live / dead
  const finalCons =
    consonants.length > initialLen ? consonants[consonants.length - 1] : null;
  let live;
  if (meta.live !== undefined && meta.live !== null) live = meta.live;
  else if (finalCons && STOP_FINALS.has(finalCons)) live = false;
  else if (finalCons && SONORANT_FINALS.has(finalCons)) live = true;
  else live = meta.long;

  const longVowel = meta.long;

  let tone: ToneName;
  if (mark === "ek") tone = effClass === "low" ? "falling" : "low";
  else if (mark === "tho") tone = effClass === "low" ? "high" : "falling";
  else if (mark === "tri") tone = "high";
  else if (mark === "chattawa") tone = "rising";
  else if (live) tone = effClass === "high" ? "rising" : "mid";
  else if (effClass === "low") tone = longVowel ? "falling" : "high";
  else tone = "low";

  return { tone, effClass, live, longVowel, mark, final: finalCons };
}

const DIACRITICS = {
  mid: "",
  low: "\u0300",
  falling: "\u0302",
  high: "\u0301",
  rising: "\u030c",
};

/**
 * Reference readings for pronunciations and syllable boundaries the spelling
 * parser cannot infer reliably. These include silent vowels, consonants read
 * twice, compound boundaries, and loanwords. Keep these explicit so every
 * vocabulary card remains covered by the tone drift check.
 *
 * Reference examples: https://en.wiktionary.org/wiki/ประโยค,
 * https://en.wiktionary.org/wiki/ศาสนา,
 * https://en.wiktionary.org/wiki/อุปสรรค.
 */
export const IRREGULARS: Partial<Record<string, ToneName[]>> = {
  "\u0e01\u0e47": ["falling"], // ก็ — written short/dead, spoken long and falling
  กรุณา: ["low", "high", "mid"],
  ผลไม้: ["rising", "high", "high"],
  โทรศัพท์: ["mid", "high", "low"],
  มหาวิทยาลัย: ["high", "rising", "high", "high", "mid", "mid"],
  วันพฤหัสบดี: ["mid", "high", "high", "low", "low", "mid", "mid"],
  ราตรีสวัสดิ์: ["mid", "mid", "low", "low"],
  ข้ามถนน: ["falling", "low", "rising"],
  อาหารอร่อย: ["mid", "rising", "low", "low"],
  ฉันมาจากอเมริกา: ["rising", "mid", "low", "low", "mid", "high", "mid"],
  ฉันทำงานที่โรงพยาบาล: [
    "rising",
    "mid",
    "mid",
    "falling",
    "mid",
    "high",
    "mid",
    "mid",
  ],
  ขอชาร์จโทรศัพท์ได้ไหม: [
    "rising",
    "falling",
    "mid",
    "high",
    "low",
    "falling",
    "rising",
  ],
  อยู่ตรงข้ามตลาด: ["low", "mid", "falling", "low", "low"],
  วันนี้วันพฤหัสบดี: [
    "mid",
    "high",
    "mid",
    "high",
    "high",
    "low",
    "low",
    "mid",
    "mid",
  ],
  เมื่อวานอากาศร้อน: ["falling", "mid", "mid", "low", "high"],
  ชาติ: ["falling"],
  ประโยค: ["low", "low"],
  แมลง: ["high", "mid"],
  ระเบียบ: ["high", "low"],
  ฤๅษี: ["mid", "rising"],
  ขณะ: ["low", "low"],
  ขโมย: ["low", "mid"],
  เฉพาะ: ["low", "high"],
  ญาติ: ["falling"],
  นิทรรศการ: ["high", "high", "low", "mid"],
  ประโยชน์: ["low", "low"],
  แมลงสาบ: ["high", "mid", "low"],
  ศาสนา: ["low", "low", "rising"],
  สกปรก: ["low", "low", "low"],
  เสมอ: ["low", "rising"],
  เหตุ: ["low"],
  กรกฎาคม: ["low", "high", "low", "mid", "mid"],
  กันยายน: ["mid", "mid", "mid"],
  ข้าพเจ้า: ["falling", "high", "falling"],
  คณิตศาสตร์: ["high", "high", "low", "low"],
  โฆษณา: ["falling", "low", "mid"],
  เฉลย: ["low", "rising"],
  ตุลาคม: ["low", "mid", "mid"],
  ทะนุถนอม: ["high", "high", "low", "rising"],
  โทรทัศน์: ["mid", "high", "high"],
  ธรรมชาติ: ["mid", "high", "falling"],
  ธรรมดา: ["mid", "high", "mid"],
  ธันวาคม: ["mid", "mid", "mid"],
  บริษัท: ["mid", "high", "low"],
  ประมาท: ["low", "low"],
  ปาฏิหาริย์: ["mid", "low", "rising"],
  พฤศจิกายน: ["high", "low", "low", "mid", "mid"],
  พฤษภาคม: ["high", "low", "mid", "mid"],
  มกราคม: ["high", "low", "mid", "mid"],
  มิถุนายน: ["high", "low", "mid", "mid"],
  มีนาคม: ["mid", "mid", "mid"],
  เมษายน: ["mid", "rising", "mid"],
  วัฒนธรรม: ["high", "high", "high", "mid"],
  สนุกสนาน: ["low", "low", "low", "rising"],
  สะดวกสบาย: ["low", "low", "low", "mid"],
  สาเหตุ: ["rising", "low"],
  สำเร็จ: ["rising", "low"],
  สิงหาคม: ["rising", "rising", "mid"],
  อังกฤษ: ["mid", "low"],
  อารมณ์: ["mid", "mid"],
  อุบัติเหตุ: ["low", "low", "low", "low"],
  กรุงเทพมหานคร: ["mid", "falling", "high", "rising", "high", "mid"],
  เกียรติ: ["low"],
  เจริญเติบโต: ["low", "mid", "low", "mid"],
  ทรมาน: ["mid", "high", "mid"],
  ปฏิบัติ: ["low", "low", "low"],
  ประวัติศาสตร์: ["low", "low", "low", "low"],
  ปรากฏ: ["mid", "low"],
  ผจญภัย: ["low", "mid", "mid"],
  เผชิญ: ["low", "mid"],
  พระมหากษัตริย์: ["high", "high", "rising", "low", "low"],
  พระราชกรณียกิจ: [
    "high",
    "falling",
    "high",
    "low",
    "high",
    "mid",
    "high",
    "low",
  ],
  พระราชนิพนธ์: ["high", "falling", "high", "high", "mid"],
  มหัศจรรย์: ["high", "low", "low", "mid"],
  รังเกียจ: ["mid", "low"],
  วิทยาศาสตร์: ["high", "high", "mid", "low"],
  เศรษฐกิจ: ["low", "low", "low"],
  สมัครสมานสามัคคี: ["low", "low", "low", "rising", "rising", "high", "mid"],
  สรุป: ["low", "low"],
  สารภาพ: ["rising", "high", "falling"],
  อนาคต: ["low", "mid", "high"],
  อนุญาต: ["low", "high", "falling"],
  อุปสรรค: ["low", "low", "low"],
  แล้วก็: ["high", "falling"],
  ตำรวจ: ["mid", "low"],
  ต่างชาติ: ["low", "falling"],
  ไซส์: ["high"],
  อันตราย: ["mid", "low", "mid"],
  ปกติ: ["low", "low", "low"],
  บริการ: ["mid", "high", "mid"],
  ภาษาไทยเรียกว่าอะไร: [
    "mid",
    "rising",
    "mid",
    "falling",
    "falling",
    "low",
    "mid",
  ],
  มีไซส์ใหญ่กว่านี้ไหม: ["mid", "high", "low", "low", "high", "rising"],
  รับบัตรไหม: ["high", "low", "rising"],
};

/** Place a tone diacritic on the first vowel letter of a romanised syllable. */
export function markSyllable(roman: string, tone: ToneName | null) {
  const diacritic = tone === null ? "" : DIACRITICS[tone];
  if (!diacritic) return roman;
  const index = roman.search(/[aeiou]/i);
  if (index === -1) return roman;
  return (
    roman.slice(0, index + 1) +
    diacritic +
    roman.slice(index + 1)
  ).normalize("NFC");
}

/**
 * Add tone diacritics to a romanised reading of `thai`.
 *
 * Any diacritics already on `roman` are stripped first, so this is idempotent
 * and preserves the vowel spelling of hand-authored entries. Returns null when
 * the Thai syllable count does not match the romanised token count, which
 * means the entry needs a human decision rather than a generated answer.
 */
export function markTransliteration(
  thai: string,
  roman: string,
): string | null {
  const spans = segmentSyllables(thai);
  const tones = IRREGULARS[thai] ?? spans.map((span) => deriveTone(span).tone);

  const stripped = roman
    .normalize("NFD")
    .replace(/[\u0300\u0301\u0302\u030c]/g, "")
    .normalize("NFC");

  const parts = stripped.split(/(\s+|-)/);
  const tokenIndexes = parts
    .map((part, index) => (part && !/^(\s+|-)$/.test(part) ? index : -1))
    .filter((index) => index !== -1);

  if (tokenIndexes.length !== tones.length) return null;

  const output = [...parts];
  tokenIndexes.forEach((partIndex, toneIndex) => {
    output[partIndex] = markSyllable(parts[partIndex], tones[toneIndex]);
  });
  return output.join("").normalize("NFC");
}

/**
 * Produce structured per-syllable reading breakdowns for the UI.
 * Preserves original Thai characters (including tone marks and silent karan)
 * and marks irregular readings explicitly so learners never see misleading rules.
 */
export function analyzeSyllables(
  thai: string,
  transliteration: string,
): SyllableBreakdown[] {
  const spans = segmentSyllables(thai);
  const irregularTones = IRREGULARS[thai];
  const romanTokens = transliteration
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);

  if (irregularTones) {
    const spansAlign = spans.length === irregularTones.length;
    const derivedInfos = spansAlign
      ? spans.map((span) => deriveTone(span))
      : [];
    const mismatches = spansAlign
      ? derivedInfos.map((info, index) => info.tone !== irregularTones[index])
      : [];

    return irregularTones.map((tone, index) => {
      const roman = romanTokens[index] ?? "";
      if (!spansAlign) {
        return {
          thai: "",
          roman,
          tone,
          irregular: true,
        };
      }

      const span = spans[index];
      const info = derivedInfos[index];
      const adjacentMismatch =
        mismatches[index] &&
        (mismatches[index - 1] === true || mismatches[index + 1] === true);
      const entry: SyllableBreakdown = {
        thai: adjacentMismatch ? "" : (span.displayText ?? span.text),
        roman,
        tone,
      };
      if (mismatches[index]) {
        entry.irregular = true;
      } else {
        if (info.effClass) entry.consonantClass = info.effClass;
        if (typeof info.live === "boolean") {
          entry.ending = info.live ? "live" : "dead";
        }
        if (typeof info.longVowel === "boolean") {
          entry.vowelLength = info.longVowel ? "long" : "short";
        }
        if (info.mark) entry.toneMark = info.mark;
        if (span.inheritedClass) entry.inheritedClass = span.inheritedClass;
      }
      return entry;
    });
  }

  return spans.map((span, index) => {
    const info = deriveTone(span);
    const entry: SyllableBreakdown = {
      thai: span.displayText ?? span.text,
      roman: romanTokens[index] ?? "",
      tone: info.tone ?? "mid",
    };
    if (info.effClass) entry.consonantClass = info.effClass;
    if (typeof info.live === "boolean") {
      entry.ending = info.live ? "live" : "dead";
    }
    if (typeof info.longVowel === "boolean") {
      entry.vowelLength = info.longVowel ? "long" : "short";
    }
    if (info.mark) entry.toneMark = info.mark;
    if (span.inheritedClass) entry.inheritedClass = span.inheritedClass;
    return entry;
  });
}
