#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { writeAudioManifest } from "./build-deck-data.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");
const outputDir = path.join(repoRoot, "public/audio/th");
const envFile = path.join(repoRoot, ".env");
const modelId = "eleven_v4";
const outputFormat = "opus_48000_96";
const languageCode = "th";
const elevenLabsApiBaseUrl = "https://api.elevenlabs.io/v1";
const googleTtsApiBaseUrl = "https://texttospeech.googleapis.com/v1";
const defaultGoogleVoice = "th-TH-Chirp3-HD-Zephyr";
const defaultGoogleSpeakingRate = 0.8;
const googleLanguageCode = "th-TH";
const googleConcurrency = 2;
const googleMinIntervalMs = 350;

export const DATASET_CONFIG = {
  words: {
    filePath: path.join(repoRoot, "src/data/words.json"),
  },
  conversation: {
    filePath: path.join(repoRoot, "src/data/conversation.json"),
  },
  examples: {
    filePath: path.join(repoRoot, "src/data/words.json"),
  },
};

function loadEnvFile(filePath) {
  return fs
    .readFile(filePath, "utf8")
    .then((contents) => {
      for (const line of contents.split(/\r?\n/u)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) {
          continue;
        }

        const separatorIndex = trimmed.indexOf("=");
        if (separatorIndex === -1) {
          continue;
        }

        const key = trimmed.slice(0, separatorIndex).trim();
        const value = trimmed.slice(separatorIndex + 1).trim();
        if (key && !(key in process.env)) {
          process.env[key] = value;
        }
      }
    })
    .catch((error) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
    });
}

export function parseArguments(argv) {
  const envProvider = (process.env.TTS_PROVIDER ?? "").trim();
  const options = {
    dryRun: false,
    force: false,
    listVoices: false,
    mode: "all",
    only: [],
    provider: isSupportedProvider(envProvider) ? envProvider : "elevenlabs",
    speakingRate: /** @type {number | null} */ (null),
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
  pnpm audio:generate -- --provider=google
  pnpm audio:generate -- --provider=google --voice=th-TH-Neural2-C --force
  pnpm audio:generate -- --provider=google --list-voices
  pnpm audio:generate
  pnpm audio:generate -- --dry-run
  pnpm audio:generate -- --mode=conversation
  pnpm audio:generate -- --mode=words --only=chan,baan
  pnpm audio:generate -- --voice-id=VOICE_ID
  pnpm audio:list-voices

Options:
  --provider=<p>        google or elevenlabs (default: TTS_PROVIDER or elevenlabs)
  --dry-run             Show the work without calling the API
  --force               Regenerate files even when they already exist
  --mode=<mode>         words, conversation, or all
  --only=<ids>          Comma-separated list of study item ids to generate
  --voice=<name>        Voice name (Google) or voice ID (ElevenLabs)
  --voice-id=<id>       Alias for --voice
  --speaking-rate=<n>   Google TTS speaking rate (0.25 to 4.0, e.g. 0.9)
  --list-voices         Print the available voices for the selected provider
  --help                Show this help message
`);
}

export function getModesForOption(mode) {
  return mode === "all" ? ["words", "conversation"] : [mode];
}

export async function readStudyItems(mode) {
  const { filePath } = DATASET_CONFIG[mode];
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(raw);

  if (mode === "examples") {
    return parsed
      .filter((entry) => entry.example && !entry.example.conversationId)
      .map((entry) => ({
        mode,
        id: entry.id,
        thai: entry.example.thai,
        charCount: [...entry.example.thai].length,
      }));
  }

  return parsed.map((entry) => ({
    mode,
    id: entry.id,
    thai: entry.thai,
    charCount: [...entry.thai].length,
  }));
}

export function getOutputPath(mode, itemId) {
  return path.join(outputDir, mode, `${itemId}.opus`);
}

async function listElevenLabsVoices(apiKey) {
  const response = await fetch(`${elevenLabsApiBaseUrl}/voices`, {
    headers: {
      "xi-api-key": apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = await response.json();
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

function buildGoogleAuthHeaders({ apiKey, accessToken, projectId }) {
  const headers = {};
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

/**
 * @param {{ text: string; voiceName: string; speakingRate?: number | null }} params
 */
export function buildGoogleSynthesizePayload({
  text,
  voiceName,
  speakingRate = null,
}) {
  /** @type {{ audioEncoding: string; speakingRate?: number }} */
  const audioConfig = {
    audioEncoding: "OGG_OPUS",
  };
  if (speakingRate !== null) {
    audioConfig.speakingRate = speakingRate;
  }

  return {
    input: { text },
    voice: {
      languageCode: googleLanguageCode,
      name: voiceName,
    },
    audioConfig,
  };
}

async function listGoogleVoices(auth) {
  const response = await fetch(
    `${googleTtsApiBaseUrl}/voices?languageCode=${encodeURIComponent(googleLanguageCode)}`,
    {
      headers: buildGoogleAuthHeaders(auth),
    },
  );

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = await response.json();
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

async function getErrorMessage(response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const payload = await response.json().catch(() => null);
    const detail =
      payload?.error?.message ??
      payload?.detail?.message ??
      payload?.detail?.status ??
      payload?.detail ??
      payload?.message;
    if (detail) {
      return `${response.status} ${response.statusText}: ${detail}`;
    }
  }

  const text = await response.text();
  if (text) {
    return `${response.status} ${response.statusText}: ${text}`;
  }

  return `${response.status} ${response.statusText}`;
}

async function generateElevenLabsAudio({ apiKey, voiceId, item }) {
  const response = await fetch(
    `${elevenLabsApiBaseUrl}/text-to-speech/${voiceId}?output_format=${outputFormat}`,
    {
      method: "POST",
      headers: {
        Accept: "audio/ogg",
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
      },
      body: JSON.stringify({
        text: item.thai,
        model_id: modelId,
        language_code: languageCode,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const audioBuffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(getOutputPath(item.mode, item.id), audioBuffer);
}

async function generateGoogleAudio({ auth, voiceName, speakingRate, item }) {
  const response = await fetch(`${googleTtsApiBaseUrl}/text:synthesize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildGoogleAuthHeaders(auth),
    },
    body: JSON.stringify(
      buildGoogleSynthesizePayload({
        text: item.thai,
        voiceName,
        speakingRate,
      }),
    ),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  const payload = await response.json();
  if (typeof payload?.audioContent !== "string" || !payload.audioContent) {
    throw new Error("Google TTS response did not include audioContent.");
  }

  const audioBuffer = Buffer.from(payload.audioContent, "base64");
  await fs.writeFile(getOutputPath(item.mode, item.id), audioBuffer);
}

function isSupportedMode(mode) {
  return (
    mode === "words" ||
    mode === "conversation" ||
    mode === "examples" ||
    mode === "all"
  );
}

function isSupportedProvider(provider) {
  return provider === "elevenlabs" || provider === "google";
}

async function main() {
  await loadEnvFile(envFile);
  const options = parseArguments(process.argv.slice(2));

  let providerContext;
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
        "ELEVENLABS_VOICE_ID is required. Set it in .env or pass --voice-id=<id>. Use pnpm audio:list-voices to inspect your account voices.",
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
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  async function processItem(item) {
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
        await providerContext.generate(item);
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
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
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

  if (summary.generated > 0) {
    await writeAudioManifest();
    console.log("Updated src/data/audio-manifest.json.");
  }

  console.log(
    `Summary: generated=${summary.generated} skipped=${summary.skipped} failed=${summary.failed} total=${summary.total} chars=${summary.totalChars}`,
  );

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

if (process.argv[1] === __filename) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
