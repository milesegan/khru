# Khru Thai Tutor

A minimal, responsive web app for native English speakers learning to read and hear common Thai words and short everyday Thai sentences.

## Stack

- Vite + React 19 (React Compiler) + TypeScript
- Tailwind CSS v4 (`@theme` + CSS `light-dark()` theming)
- Zustand (sparse persisted SRS progress + deterministic session queue)
- Vitest + Testing Library
- ESLint + Prettier

## Features

- **Spaced repetition (`Words` & `Conversation` decks):** 750 Thai vocabulary entries plus 153 everyday conversation sentence cards, introducing unseen cards progressively by difficulty with real spaced review intervals (`Again`, `Got it`, `Easy`), instant Undo, and Practice Ahead
- **Age 6–11 reading levels & topic categories:** Grouped category selector showing per-category mastery counts across all 349 study-sheet words and topic decks
- **Syllable & tone-rule decoding:** Precomputed syllable breakdowns showing consonant class, live/dead ending, vowel length, tone marks, leading-consonant inheritance, and irregular spelling indicators
- **Thai script font training:** Switch between looped (`Sarabun`), loopless (`IBM Plex Sans Thai`), or per-card mixed typography
- **Tappable conversation glosses:** Pre-tokenized conversation sentences link directly into the vocabulary deck with native popover definitions and word audio
- **Read & Listen drills + `0.75×` slow audio:** Practice Thai-first or audio-first with content-hashed Opus audio, next-card preloading, and Web Audio UI chimes
- **Deck browser, search & backup:** Search by Thai text, tone-marked or unaccented transliteration, or English meaning; jump to any card, reset or retire individual cards, and export/import JSON progress backups
- **Offline PWA & light/dark theme:** Follows system color scheme by default with an explicit `System / Light / Dark` setting and offline service worker caching

## Development

Use Bun for development and the project tooling, and pnpm for package management. Node.js 22.18 or a newer LTS release is needed for deck regeneration.

Install dependencies:

```bash
pnpm install
```

Start the dev server:

```bash
bun run dev
```

## Quality Checks

Run these before committing (each command uses Bun):

```bash
pnpm format:check
pnpm lint
pnpm test:run
pnpm build
```

Auto-fix formatting and lint issues:

```bash
pnpm format
pnpm lint:fix
```

## Data & Audio Tooling

Rebuild precomputed syllable breakdowns, conversation word tokens, and `src/data/audio-manifest.json` after editing `src/data/words.json` or `src/data/conversation.json`:

```bash
bun run data:build
```

Full deck regeneration uses Node.js for consistency with the Thai word segmentation used to create the existing audio timings.

Rebuild only the hashed audio manifest from existing `.opus` files:

```bash
bun run audio:manifest
```

Generate static Thai pronunciation assets with Google Cloud TTS (native `th-TH` Chirp 3 HD / Neural2 voices, native `OGG_OPUS`) or ElevenLabs (automatically updates `src/data/audio-manifest.json`):

```bash
cp -n .env.example .env

# Google Cloud Text-to-Speech (set GOOGLE_TTS_API_KEY in .env; defaults to th-TH-Neural2-C at 0.85x with word timestamps)
bun run audio:generate --provider=google --list-voices
bun run audio:generate --provider=google --force

# ElevenLabs (set ELEVENLABS_API_KEY in .env)
# The Thai deck uses Eleven v4 with Orn. Check character counts before regenerating.
bun run audio:list-voices
bun run audio:generate --provider=elevenlabs --voice-id=wwyecXqn9Jcny1iriCQT --force --dry-run
bun run audio:generate --provider=elevenlabs --voice-id=wwyecXqn9Jcny1iriCQT --force
```

Options:

- `--provider=google|elevenlabs` selects the TTS provider (defaults to `TTS_PROVIDER` or `elevenlabs`).
- `--mode=words|conversation|examples|all` selects which audio set to generate. The default is `all` (isolated words, conversation sentences, and custom word example sentences).
- `--only=<id,id>` limits generation to specific study item ids.
- `--voice=<name>` / `--voice-id=<id>` overrides the configured voice.
- `--speaking-rate=<n>` sets Google TTS speed (`0.25` to `4.0`, e.g. `0.85`).
- `--force` regenerates files even when they already exist.

Generated files are saved to:

- `public/audio/th/words/<word-id>.opus`
- `public/audio/th/conversation/<conversation-id>.opus`
- `public/audio/th/examples/<word-id>.opus` (for words whose example is not linked to a conversation sentence)
- `src/data/audio-timings.json` (token start times from the same render, using ElevenLabs character alignment or Google SSML marks)
