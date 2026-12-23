#!/usr/bin/env bun

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { validateDeck } from "../src/data/schema.ts";
import type { AudioTimings } from "../src/types.ts";
import {
  CONVERSATION_JSON_PATH,
  WORDS_JSON_PATH,
  writeAudioManifest,
} from "./build-deck-data.ts";

const repoRoot = path.resolve(import.meta.dirname, "..");
const outputDir = path.join(repoRoot, "public/audio/th");
const modelId = "eleven_v4";
const outputFormat = "opus_48000_96";
const languageCode = "th";
const elevenLabsApiBaseUrl = "https://api.elevenlabs.io/v1";
const googleTtsApiBaseUrl = "https://texttospeech.googleapis.com/v1beta1";
const defaultGoogleVoice = "th-TH-Neural2-C";
const defaultGoogleSpeakingRate = 0.85;
const googleLanguageCode = "th-TH";
const googleConcurrency = 6;
const googleMinIntervalMs = 100;
export const AUDIO_TIMINGS_PATH = path.join(
  repoRoot,
  "src/data/audio-timings.json",
);

export const DATASET_CONFIG = {
  words: {
    filePath: WORDS_JSON_PATH,
  },
  conversation: {
    filePath: CONVERSATION_JSON_PATH,
  },
  examples: {
    filePath: WORDS_JSON_PATH,
  },
};

type AudioMode = keyof typeof DATASET_CONFIG;
type GenerationMode = AudioMode | "all";
type Provider = "elevenlabs" | "google";

type GenerationOptions = {
  dryRun: boolean;
  force: boolean;
  listVoices: boolean;
  mode: GenerationMode;
  only: string[];
  provider: Provider;
  speakingRate: number | null;
  voiceId: string;
};

type AudioItem = {
  mode: AudioMode;
  id: string;
  thai: string;
  tokens?: string[];
  charCount: number;
};

type ProviderContext = {
  concurrency: number;
  minIntervalMs?: number;
  label: string;
  generate: (item: AudioItem) => Promise<GeneratedAudio>;
};

type GeneratedAudio = {
  audio: Buffer;
  timings: number[] | null;
};

type GoogleAuth = {
  apiKey: string;
  accessToken: string;
  projectId: string;
};

type GoogleSynthesizeParams = {
  text: string;
  tokens?: string[] | null;
  voiceName: string;
  speakingRate?: number | null;
};

type ElevenLabsAlignment = {
  characters?: string[];
  character_start_times_seconds?: number[];
};

export function parseArguments(argv: string[]): GenerationOptions {
  const envProvider = (process.env.TTS_PROVIDER ?? "").trim();
  const options: GenerationOptions = {
    dryRun: false,
    force: false,
    listVoices: false,
    mode: "all",
    only: [],
    provider: isSupportedProvider(envProvider) ? envProvider : "elevenlabs",
    speakingRate: null,
    voiceId: "",
  };

  for (const argument of argv) {
    if (argument === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (argument === "--force") {
      options.force = true;
      continue;
    }

    if (argument === "--list-voices") {
      options.listVoices = true;
      continue;
    }

    if (argument.startsWith("--provider=")) {
      const provider = argument.slice("--provider=".length).trim();

      if (!isSupportedProvider(provider)) {
        throw new Error(`Unknown provider: ${provider}`);
      }

      options.provider = provider;
      continue;
    }

    if (argument.startsWith("--mode=")) {
      const mode = argument.slice("--mode=".length).trim();

      if (!isSupportedMode(mode)) {
        throw new Error(`Unknown mode: ${mode}`);
      }

      options.mode = mode;
      continue;
    }

    if (argument.startsWith("--only=")) {
      options.only = argument
        .slice("--only=".length)
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      continue;
    }

    if (argument.startsWith("--voice-id=")) {
      options.voiceId = argument.slice("--voice-id=".length).trim();
      continue;
    }

    if (argument.startsWith("--voice=")) {
      options.voiceId = argument.slice("--voice=".length).trim();
      continue;
    }

    if (argument.startsWith("--speaking-rate=")) {
      const rawRate = argument.slice("--speaking-rate=".length).trim();
      const parsed = Number(rawRate);
      if (!Number.isFinite(parsed) || parsed < 0.25 || parsed > 4) {
        throw new Error(
          `Invalid speaking rate: ${rawRate} (expected a number between 0.25 and 4.0)`,
        );
      }
      options.speakingRate = parsed;
      continue;
    }

    if (argument === "--help") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return options;
}

function printHelp() {
  console.log(`Generate Thai pronunciation audio with Google Cloud TTS or ElevenLabs.

Usage:
  bun run audio:generate --provider=google
  bun run audio:generate --provider=google --voice=th-TH-Neural2-C --force
  bun run audio:generate --provider=google --list-voices
  bun run audio:generate
  bun run audio:generate --dry-run
  bun run audio:generate --mode=conversation
  bun run audio:generate --mode=examples --only=chan,baan
  bun run audio:generate --voice-id=VOICE_ID
  bun run audio:list-voices

Options:
  --provider=<p>        google or elevenlabs (default: TTS_PROVIDER or elevenlabs)
  --dry-run             Show the work without calling the API
  --force               Regenerate files even when they already exist
  --mode=<mode>         words, conversation, examples, or all
  --only=<ids>          Comma-separated list of study item ids to generate
  --voice=<name>        Voice name (Google) or voice ID (ElevenLabs)
  --voice-id=<id>       Alias for --voice
  --speaking-rate=<n>   Google TTS speaking rate (0.25 to 4.0, e.g. 0.9)
  --list-voices         Print the available voices for the selected provider
  --help                Show this help message
`);
}

export function getModesForOption(mode: GenerationMode): AudioMode[] {
  return mode === "all" ? ["words", "conversation", "examples"] : [mode];
}

export async function readStudyItems(mode: AudioMode): Promise<AudioItem[]> {
  const { filePath } = DATASET_CONFIG[mode];
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = validateDeck(JSON.parse(raw), mode);

  if (mode === "examples") {
    return parsed.flatMap((entry) => {
      const example = entry.example;
      if (!example || example.conversationId) return [];
      return [
        {
          mode,
          id: entry.id,
          thai: example.thai,
          tokens: example.tokens?.map((token) => token.text),
          charCount: [...example.thai].length,
        },
      ];
    });
  }

  return parsed.map((entry) => ({
    mode,
    id: entry.id,
    thai: entry.thai,
    tokens:
      mode === "conversation"
        ? entry.tokens?.map((token) => token.text)
        : undefined,
    charCount: [...entry.thai].length,
  }));
}

export function getOutputPath(mode: AudioMode, itemId: string) {
  return path.join(outputDir, mode, `${itemId}.opus`);
}

async function listElevenLabsVoices(apiKey: string) {
  const response = await fetch(`${elevenLabsApiBaseUrl}/voices`, {
    headers: {
      "xi-api-key": apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = (await response.json()) as {
    voices?: {
      voice_id: string;
      name: string;
      category?: string;
      labels?: Record<string, string>;
    }[];
  };
  const voices = Array.isArray(payload.voices) ? payload.voices : [];
  for (const voice of voices) {
    const labels =
      voice.labels && typeof voice.labels === "object"
        ? Object.entries(voice.labels)
            .map(([key, value]) => `${key}=${value}`)
            .join(", ")
        : "";
    console.log(
      `${voice.voice_id}\t${voice.name}\t${voice.category ?? "unknown"}${
        labels ? `\t${labels}` : ""
      }`,
    );
  }
}

function buildGoogleAuthHeaders({
  apiKey,
  accessToken,
  projectId,
}: GoogleAuth) {
  const headers: Record<string, string> = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (apiKey) {
    headers["X-Goog-Api-Key"] = apiKey;
  }
  if (projectId) {
    headers["X-Goog-User-Project"] = projectId;
  }
  return headers;
}

function escapeXml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Build an SSML `<speak>` string with `<mark name="t{i}"/>` inserted before
 * each word token while preserving any original whitespace between clauses.
 */
export function buildMarkedSsml(text: string, tokens: string[]) {
  let cursor = 0;
  let ssml = "<speak>";

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const matchIndex = text.indexOf(token, cursor);
    if (matchIndex === -1) {
      ssml += `<mark name="t${i}"/>${escapeXml(token)}`;
      continue;
    }
    if (matchIndex > cursor) {
      ssml += escapeXml(text.slice(cursor, matchIndex));
    }
    ssml += `<mark name="t${i}"/>${escapeXml(token)}`;
    cursor = matchIndex + token.length;
  }

  if (cursor < text.length) {
    ssml += escapeXml(text.slice(cursor));
  }

  ssml += "</speak>";
  return ssml;
}

export function buildGoogleSynthesizePayload({
  text,
  tokens = null,
  voiceName,
  speakingRate = null,
}: GoogleSynthesizeParams) {
  const audioConfig: { audioEncoding: string; speakingRate?: number } = {
    audioEncoding: "OGG_OPUS",
  };
  if (speakingRate !== null) {
    audioConfig.speakingRate = speakingRate;
  }

  const useMarks = Array.isArray(tokens) && tokens.length > 0;

  return {
    input: useMarks ? { ssml: buildMarkedSsml(text, tokens) } : { text },
    voice: {
      languageCode: googleLanguageCode,
      name: voiceName,
    },
    audioConfig,
    ...(useMarks ? { enableTimePointing: ["SSML_MARK"] } : {}),
  };
}

async function listGoogleVoices(auth: GoogleAuth) {
  const response = await fetch(
    `${googleTtsApiBaseUrl}/voices?languageCode=${encodeURIComponent(googleLanguageCode)}`,
    {
      headers: buildGoogleAuthHeaders(auth),
    },
  );

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = (await response.json()) as {
    voices?: {
      name: string;
      ssmlGender?: string;
      naturalSampleRateHertz?: number;
    }[];
  };
  const voices = Array.isArray(payload.voices) ? payload.voices : [];
  const sorted = [...voices].sort((a, b) =>
    String(a.name ?? "").localeCompare(String(b.name ?? "")),
  );
  for (const voice of sorted) {
    console.log(
      `${voice.name}\t${voice.ssmlGender ?? "UNKNOWN"}\t${voice.naturalSampleRateHertz ?? ""}Hz`,
    );
  }
}

async function getErrorMessage(response: Response) {
  const text = await response.text().catch(() => "");
  let detail = text;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const payload = JSON.parse(text) as {
        error?: { message?: string };
        detail?: { message?: string; status?: string } | string | null;
        message?: string;
      } | null;
      const detailObject =
        typeof payload?.detail === "object" ? payload.detail : undefined;
      const message =
        payload?.error?.message ??
        detailObject?.message ??
        detailObject?.status ??
        payload?.detail ??
        payload?.message;
      if (typeof message === "string" && message) {
        detail = message;
      }
    } catch {
      // Keep the raw body when the provider returns malformed JSON.
    }
  }

  const status = `${response.status} ${response.statusText}`;
  return detail ? `${status}: ${detail}` : status;
}

// ElevenLabs aligns characters in the original text, including Thai marks and
// spaces. Walk forward so repeated words map to distinct occurrences.
export function getElevenLabsTimings(
  item: Pick<AudioItem, "id" | "thai"> & { tokens: string[] },
  alignment: ElevenLabsAlignment | null | undefined,
): number[] {
  const chars = alignment?.characters;
  const starts = alignment?.character_start_times_seconds;
  if (
    !Array.isArray(chars) ||
    !Array.isArray(starts) ||
    chars.length !== starts.length ||
    chars.join("") !== item.thai
  ) {
    throw new Error(`Mismatched ElevenLabs alignment for ${item.id}`);
  }
  const offsets = new Map<number, number>();
  let offset = 0;
  for (const [index, character] of chars.entries()) {
    offsets.set(offset, starts[index]);
    offset += character.length;
  }
  let cursor = 0;
  let previous = -1;
  return item.tokens.map((token) => {
    const index = item.thai.indexOf(token, cursor);
    const start = offsets.get(index);
    if (
      start === undefined ||
      !Number.isFinite(start) ||
      start < 0 ||
      start <= previous
    ) {
      throw new Error(`Invalid ElevenLabs timing for ${item.id}: ${token}`);
    }
    previous = start;
    cursor = index + token.length;
    return start;
  });
}

export function buildElevenLabsPayload(item: Pick<AudioItem, "mode" | "thai">) {
  const standalone = item.mode === "words";
  return {
    // Orn otherwise reads หก as an interjection when it appears alone.
    text: standalone && item.thai === "หก" ? "“หก”" : item.thai,
    model_id: modelId,
    language_code: languageCode,
    // Prevent expansions like โทร → โทรศัพท์ and อา → อาทิตย์.
    ...(standalone ? { apply_text_normalization: "off" } : {}),
  };
}

async function generateElevenLabsAudio({
  apiKey,
  voiceId,
  item,
}: {
  apiKey: string;
  voiceId: string;
  item: AudioItem;
}): Promise<GeneratedAudio> {
  const response = await fetch(
    `${elevenLabsApiBaseUrl}/text-to-speech/${voiceId}/with-timestamps?output_format=${outputFormat}`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
      },
      body: JSON.stringify(buildElevenLabsPayload(item)),
    },
  );

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = (await response.json()) as {
    audio_base64: string;
    alignment?: ElevenLabsAlignment | null;
  };
  const timings = item.tokens?.length
    ? getElevenLabsTimings({ ...item, tokens: item.tokens }, payload.alignment)
    : null;
  return {
    audio: decodeOpusAudio(
      payload.audio_base64,
      `ElevenLabs audio for ${item.id}`,
    ),
    timings,
  };
}

function decodeOpusAudio(encoded: unknown, label: string): Buffer {
  if (typeof encoded !== "string" || !encoded) {
    throw new Error(`Missing ${label}`);
  }
  const audio = Buffer.from(encoded, "base64");
  if (audio.toString("ascii", 0, 4) !== "OggS") {
    throw new Error(`Invalid ${label}`);
  }
  return audio;
}

export function parseMarkTimepoints(
  timepoints: unknown,
  expectedCount: number,
): number[] | null {
  if (!Array.isArray(timepoints) || timepoints.length === 0) {
    return null;
  }

  const ordered = new Array<number | undefined>(expectedCount).fill(undefined);
  for (const tp of timepoints as unknown[]) {
    if (
      !tp ||
      typeof tp !== "object" ||
      !("markName" in tp) ||
      !("timeSeconds" in tp) ||
      typeof tp.markName !== "string" ||
      typeof tp.timeSeconds !== "number" ||
      !Number.isFinite(tp.timeSeconds) ||
      tp.timeSeconds < 0
    ) {
      continue;
    }
    const match = /^t(\d+)$/u.exec(tp.markName);
    if (!match) continue;
    const index = Number(match[1]);
    if (index >= 0 && index < expectedCount) {
      ordered[index] = Math.round(tp.timeSeconds * 1000) / 1000;
    }
  }

  if (!ordered.every((value) => typeof value === "number")) {
    return null;
  }
  return ordered.every(
    (value, index) => index === 0 || value > ordered[index - 1],
  )
    ? ordered
    : null;
}

export async function generateGoogleAudio({
  auth,
  voiceName,
  speakingRate,
  item,
}: {
  auth: GoogleAuth;
  voiceName: string;
  speakingRate: number;
  item: AudioItem;
}): Promise<GeneratedAudio> {
  const tokens =
    item.mode === "conversation" || item.mode === "examples"
      ? item.tokens
      : null;
  const response = await fetch(`${googleTtsApiBaseUrl}/text:synthesize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildGoogleAuthHeaders(auth),
    },
    body: JSON.stringify(
      buildGoogleSynthesizePayload({
        text: item.thai,
        tokens,
        voiceName,
        speakingRate,
      }),
    ),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = (await response.json()) as {
    audioContent?: string;
    timepoints?: unknown;
  } | null;
  const timings = tokens?.length
    ? parseMarkTimepoints(payload?.timepoints, tokens.length)
    : null;
  if (tokens?.length && !timings) {
    throw new Error(`Invalid Google TTS timings for ${item.id}`);
  }
  return {
    audio: decodeOpusAudio(
      payload?.audioContent,
      `Google TTS audio for ${item.id}`,
    ),
    timings,
  };
}

function isSupportedMode(mode: string): mode is GenerationMode {
  return (
    mode === "words" ||
    mode === "conversation" ||
    mode === "examples" ||
    mode === "all"
  );
}

function isSupportedProvider(provider: string): provider is Provider {
  return provider === "elevenlabs" || provider === "google";
}

async function main() {
  const options = parseArguments(process.argv.slice(2));

  let providerContext: ProviderContext;
  if (options.provider === "google") {
    const apiKey = process.env.GOOGLE_TTS_API_KEY ?? "";
    const accessToken = process.env.GOOGLE_CLOUD_ACCESS_TOKEN ?? "";
    const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? "";

    if (!apiKey && !accessToken) {
      throw new Error(
        "GOOGLE_TTS_API_KEY (or GOOGLE_CLOUD_ACCESS_TOKEN) is required in .env or the shell for --provider=google.",
      );
    }

    const auth = { apiKey, accessToken, projectId };
    if (options.listVoices) {
      await listGoogleVoices(auth);
      return;
    }

    const voiceName =
      options.voiceId || process.env.GOOGLE_TTS_VOICE || defaultGoogleVoice;
    const envRate = process.env.GOOGLE_TTS_SPEAKING_RATE
      ? Number(process.env.GOOGLE_TTS_SPEAKING_RATE)
      : null;
    const speakingRate =
      options.speakingRate ??
      (envRate !== null && Number.isFinite(envRate)
        ? envRate
        : defaultGoogleSpeakingRate);
    providerContext = {
      concurrency: googleConcurrency,
      minIntervalMs: googleMinIntervalMs,
      label: `google (${voiceName}, rate=${speakingRate}, OGG_OPUS)`,
      generate: (item) =>
        generateGoogleAudio({
          auth,
          voiceName,
          speakingRate,
          item,
        }),
    };
  } else {
    const apiKey = process.env.ELEVENLABS_API_KEY ?? "";
    if (!apiKey) {
      throw new Error("ELEVENLABS_API_KEY is required in .env or the shell.");
    }

    if (options.listVoices) {
      await listElevenLabsVoices(apiKey);
      return;
    }

    const voiceId = options.voiceId || process.env.ELEVENLABS_VOICE_ID || "";
    if (!voiceId) {
      throw new Error(
        "ELEVENLABS_VOICE_ID is required. Set it in .env or pass --voice-id=<id>. Use bun run audio:list-voices to inspect your account voices.",
      );
    }

    providerContext = {
      concurrency: 1,
      label: `elevenlabs (${modelId}, ${outputFormat})`,
      generate: (item) => generateElevenLabsAudio({ apiKey, voiceId, item }),
    };
  }

  const items = (
    await Promise.all(getModesForOption(options.mode).map(readStudyItems))
  ).flat();
  const onlySet =
    options.only.length > 0
      ? new Set(options.only.map((id) => id.trim()))
      : null;
  const filteredItems = onlySet
    ? items.filter((item) => onlySet.has(item.id))
    : items;
  const missingIds = onlySet
    ? [...onlySet].filter((id) => !filteredItems.some((item) => item.id === id))
    : [];

  if (missingIds.length > 0) {
    throw new Error(`Unknown study item ids: ${missingIds.join(", ")}`);
  }

  await Promise.all(
    getModesForOption(options.mode).map((mode) =>
      fs.mkdir(path.join(outputDir, mode), { recursive: true }),
    ),
  );

  const summary = {
    total: filteredItems.length,
    totalChars: filteredItems.reduce((sum, item) => sum + item.charCount, 0),
    generated: 0,
    skipped: 0,
    failed: 0,
    timingsRecorded: 0,
  };

  const collectedTimings: AudioTimings = {
    conversation: {},
    examples: {},
  };

  if (options.dryRun) {
    console.log(
      `Dry run: ${summary.total} files, ${summary.totalChars} Thai characters, mode ${options.mode}, provider ${providerContext.label}`,
    );
    return;
  }

  const concurrency = Math.max(1, providerContext.concurrency ?? 1);
  const minIntervalMs = providerContext.minIntervalMs ?? 0;
  let cursor = 0;
  let nextSlotAt = 0;

  async function waitForRateSlot() {
    if (minIntervalMs <= 0) return;
    const now = Date.now();
    const waitMs = Math.max(0, nextSlotAt - now);
    nextSlotAt = Math.max(now, nextSlotAt) + minIntervalMs;
    if (waitMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
    }
  }

  async function processItem(item: AudioItem) {
    const outputPath = getOutputPath(item.mode, item.id);
    const alreadyExists = await fs
      .access(outputPath)
      .then(() => true)
      .catch(() => false);

    if (alreadyExists && !options.force) {
      summary.skipped += 1;
      console.log(`skip ${item.id}`);
      return;
    }

    const maxAttempts = 6;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await waitForRateSlot();
        console.log(
          `generate ${item.id} -> ${path.relative(repoRoot, outputPath)}`,
        );
        const { audio, timings } = await providerContext.generate(item);
        await fs.writeFile(outputPath, audio);
        if (
          Array.isArray(timings) &&
          (item.mode === "conversation" || item.mode === "examples")
        ) {
          collectedTimings[item.mode][item.id] = timings;
          summary.timingsRecorded += 1;
        }
        summary.generated += 1;
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const isRateLimit = /\b429\b/.test(message);
        const retryable = isRateLimit || /\b(500|502|503|504)\b/.test(message);
        if (retryable && attempt < maxAttempts) {
          const backoffMs = isRateLimit
            ? Math.min(60_000, 5000 * attempt)
            : 1000 * attempt;
          if (isRateLimit) {
            nextSlotAt = Math.max(nextSlotAt, Date.now() + backoffMs);
          }
          await new Promise<void>((resolve) => setTimeout(resolve, backoffMs));
          continue;
        }
        summary.failed += 1;
        console.error(`failed ${item.id}: ${message}`);
        return;
      }
    }
  }

  async function worker() {
    while (cursor < filteredItems.length) {
      const next = filteredItems[cursor];
      cursor += 1;
      await processItem(next);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, filteredItems.length) }, () =>
      worker(),
    ),
  );

  if (summary.timingsRecorded > 0) {
    let existing: AudioTimings = { conversation: {}, examples: {} };
    try {
      const rawExisting = await fs.readFile(AUDIO_TIMINGS_PATH, "utf8");
      const parsed = JSON.parse(rawExisting) as Partial<AudioTimings>;
      existing = {
        conversation: parsed.conversation ?? {},
        examples: parsed.examples ?? {},
      };
    } catch (error) {
      if (!(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT"
      )) {
        throw error;
      }
    }

    const sortKeys = (record: Record<string, number[]>) =>
      Object.fromEntries(
        Object.entries(record).sort(([a], [b]) => a.localeCompare(b)),
      );

    const merged = {
      conversation: sortKeys({
        ...existing.conversation,
        ...collectedTimings.conversation,
      }),
      examples: sortKeys({
        ...existing.examples,
        ...collectedTimings.examples,
      }),
    };

    await fs.writeFile(
      AUDIO_TIMINGS_PATH,
      `${JSON.stringify(merged, null, 2)}\n`,
      "utf8",
    );
    console.log(
      `Updated src/data/audio-timings.json (conversation=${Object.keys(merged.conversation).length}, examples=${Object.keys(merged.examples).length}).`,
    );
  }

  if (summary.generated > 0) {
    await writeAudioManifest();
    console.log("Updated src/data/audio-manifest.json.");
  }

  console.log(
    `Summary: generated=${summary.generated} skipped=${summary.skipped} failed=${summary.failed} timings=${summary.timingsRecorded} total=${summary.total} chars=${summary.totalChars}`,
  );

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
