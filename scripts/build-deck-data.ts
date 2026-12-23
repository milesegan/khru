#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { validateDeck } from "../src/data/schema.ts";
import type { AudioManifest, StudyEntry, WordToken } from "../src/types.ts";
import { analyzeSyllables } from "./thai-tone.ts";

const repoRoot = path.resolve(import.meta.dirname, "..");

export const WORDS_JSON_PATH = path.join(repoRoot, "src/data/words.json");
export const CONVERSATION_JSON_PATH = path.join(
  repoRoot,
  "src/data/conversation.json",
);
export const AUDIO_MANIFEST_PATH = path.join(
  repoRoot,
  "src/data/audio-manifest.json",
);
const AUDIO_ROOT = path.join(repoRoot, "public/audio");

/**
 * Tokenize a Thai conversation sentence into word spans and link matching
 * spans to entries in the words deck. Uses Intl.Segmenter for Thai word
 * boundaries, then greedily merges adjacent segments that form a known
 * compound word in the vocabulary deck.
 */
export function tokenizeConversation(
  thai: string,
  wordByThai: ReadonlyMap<string, string>,
): WordToken[] {
  // Preserve names that the Thai segmenter splits across word boundaries.
  const segmenter = new Intl.Segmenter("th", { granularity: "word" });
  const baseWords = thai.split(/(บีทีเอส|แอนนา)/u).flatMap((part, index) =>
    index % 2 === 1
      ? [part]
      : Array.from(segmenter.segment(part))
          .filter((segment) => segment.isWordLike !== false)
          .map((segment) => segment.segment.trim())
          .filter(Boolean),
  );

  if (baseWords.length === 0) {
    const wordId = wordByThai.get(thai);
    return [wordId ? { text: thai, wordId } : { text: thai }];
  }

  const tokens: WordToken[] = [];
  let index = 0;

  while (index < baseWords.length) {
    let matchedLen = 0;
    let matchedText = "";
    let matchedWordId;

    const maxSpan = Math.min(4, baseWords.length - index);
    for (let spanLen = maxSpan; spanLen >= 1; spanLen -= 1) {
      const candidate = baseWords.slice(index, index + spanLen).join("");
      const wordId = wordByThai.get(candidate);
      if (wordId) {
        matchedLen = spanLen;
        matchedText = candidate;
        matchedWordId = wordId;
        break;
      }
    }

    if (matchedLen > 0) {
      tokens.push({ text: matchedText, wordId: matchedWordId });
      index += matchedLen;
    } else {
      tokens.push({ text: baseWords[index] });
      index += 1;
    }
  }

  return tokens;
}

/**
 * Tokenize a word's example sentence while guaranteeing that every occurrence
 * of `targetThai` remains an intact token so both visual highlighting and
 * speech-synced word timings align with the target word.
 */
export function tokenizeExample(
  sentence: string,
  targetThai: string,
  wordByThai: ReadonlyMap<string, string>,
  targetWordId = wordByThai.get(targetThai),
): WordToken[] {
  if (!targetThai || !sentence.includes(targetThai)) {
    return tokenizeConversation(sentence, wordByThai);
  }

  const parts = sentence.split(targetThai);
  const tokens: WordToken[] = [];

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part.trim()) {
      tokens.push(...tokenizeConversation(part, wordByThai));
    }
    if (i < parts.length - 1) {
      tokens.push(
        targetWordId
          ? { text: targetThai, wordId: targetWordId }
          : { text: targetThai },
      );
    }
  }

  return tokens;
}

async function hashDirectoryOpusFiles(
  dirPath: string,
): Promise<Record<string, string>> {
  let entries: string[];
  try {
    entries = await fs.readdir(dirPath);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return {};
    }
    throw error;
  }

  const opusFiles = entries.filter((name) => name.endsWith(".opus")).sort();
  const hashes: Record<string, string> = {};

  for (const fileName of opusFiles) {
    const id = fileName.slice(0, -".opus".length);
    const contents = await fs.readFile(path.join(dirPath, fileName));
    hashes[id] = crypto
      .createHash("sha256")
      .update(contents)
      .digest("hex")
      .slice(0, 8);
  }

  return hashes;
}

export async function writeAudioManifest(): Promise<AudioManifest> {
  const [words, conversation, examples, ui] = await Promise.all([
    hashDirectoryOpusFiles(path.join(AUDIO_ROOT, "th/words")),
    hashDirectoryOpusFiles(path.join(AUDIO_ROOT, "th/conversation")),
    hashDirectoryOpusFiles(path.join(AUDIO_ROOT, "th/examples")),
    hashDirectoryOpusFiles(path.join(AUDIO_ROOT, "ui")),
  ]);

  const manifest = { words, conversation, examples, ui };
  await fs.writeFile(
    AUDIO_MANIFEST_PATH,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  return manifest;
}

export function buildWordLookup(words: readonly StudyEntry[]) {
  const wordByThai = new Map<string, string>();
  // Prefer lower-difficulty / earlier entries when a Thai spelling has homographs.
  const sorted = [...words].sort((a, b) => a.difficulty - b.difficulty);
  for (const item of sorted) {
    if (!wordByThai.has(item.thai)) {
      wordByThai.set(item.thai, item.id);
    }
  }
  return wordByThai;
}

export async function enrichDeckJsonFiles() {
  const [wordsText, conversationText] = await Promise.all([
    fs.readFile(WORDS_JSON_PATH, "utf8"),
    fs.readFile(CONVERSATION_JSON_PATH, "utf8"),
  ]);
  const rawWords = JSON.parse(wordsText) as StudyEntry[];
  const rawConversation = JSON.parse(conversationText) as StudyEntry[];

  const wordByThai = buildWordLookup(rawWords);

  const enrichedConversation = rawConversation.map((item) => ({
    id: item.id,
    thai: item.thai,
    transliteration: item.transliteration,
    meaning: item.meaning,
    note: item.note,
    difficulty: item.difficulty,
    tags: item.tags,
    syllables: analyzeSyllables(item.thai, item.transliteration),
    tokens: tokenizeConversation(item.thai, wordByThai),
  }));

  const conversationTokensById = new Map(
    enrichedConversation.map((item) => [item.id, item.tokens]),
  );

  const enrichedWords = rawWords.map((item) => ({
    id: item.id,
    thai: item.thai,
    transliteration: item.transliteration,
    meaning: item.meaning,
    note: item.note,
    difficulty: item.difficulty,
    tags: item.tags,
    syllables: analyzeSyllables(item.thai, item.transliteration),
    ...(item.example
      ? {
          example: {
            ...item.example,
            tokens:
              (item.example.conversationId
                ? conversationTokensById.get(item.example.conversationId)
                : undefined) ??
              tokenizeExample(
                item.example.thai,
                item.thai,
                wordByThai,
                item.id,
              ),
          },
        }
      : {}),
  }));

  validateDeck(enrichedWords, "words");
  validateDeck(enrichedConversation, "conversation");

  await fs.writeFile(
    WORDS_JSON_PATH,
    `${JSON.stringify(enrichedWords, null, 2)}\n`,
    "utf8",
  );
  await fs.writeFile(
    CONVERSATION_JSON_PATH,
    `${JSON.stringify(enrichedConversation, null, 2)}\n`,
    "utf8",
  );

  return {
    wordsCount: enrichedWords.length,
    conversationCount: enrichedConversation.length,
  };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const manifestOnly = args.has("--manifest-only");

  if (!manifestOnly) {
    const { wordsCount, conversationCount } = await enrichDeckJsonFiles();
    console.log(
      `Enriched ${wordsCount} words and ${conversationCount} conversation entries.`,
    );
  }

  const manifest = await writeAudioManifest();
  console.log(
    `Wrote audio manifest: words=${Object.keys(manifest.words).length}, conversation=${Object.keys(manifest.conversation).length}, examples=${Object.keys(manifest.examples).length}, ui=${Object.keys(manifest.ui).length}`,
  );
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
