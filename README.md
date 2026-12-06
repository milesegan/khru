# Khru Thai Tutor

A minimal, responsive web app for native English speakers learning to read and hear common Thai words and short everyday Thai sentences.

## Stack

- Vite + React 19 (React Compiler) + TypeScript
- Tailwind CSS v4 (`@theme` + CSS `light-dark()` theming)
- Zustand (sparse persisted SRS progress + deterministic session queue)
- Vitest + Testing Library
- ESLint + Prettier

## Features

- **Spaced repetition (`Words` & `Conversation` decks):** 547 Thai vocabulary entries plus 152 conversation, compound, and phrase cards, introducing unseen cards progressively by difficulty with real spaced review intervals (`Again`, `Got it`, `Easy`), instant Undo, and Practice Ahead
- **Age 6–11 reading levels & topic categories:** Grouped category selector showing per-category mastery counts across all 349 study-sheet words and topic decks
- **Syllable & tone-rule decoding:** Precomputed syllable breakdowns showing consonant class, live/dead ending, vowel length, tone marks, leading-consonant inheritance, and irregular spelling indicators
- **Thai script font training:** Switch between looped (`Sarabun`), loopless (`IBM Plex Sans Thai`), or per-card mixed typography
- **Tappable conversation glosses:** Pre-tokenized conversation sentences link directly into the vocabulary deck with native popover definitions and word audio
- **Read & Listen drills + `0.75×` slow audio:** Practice Thai-first or audio-first with content-hashed Opus audio, next-card preloading, and Web Audio UI chimes
- **Deck browser, search & backup:** Search by Thai text, tone-marked or unaccented transliteration, or English meaning; jump to any card, reset or retire individual cards, and export/import JSON progress backups
- **Offline PWA & light/dark theme:** Follows system color scheme by default with an explicit `System / Light / Dark` setting and offline service worker caching

## Development

Install dependencies:

```bash
pnpm install
```

Start the dev server:

```bash
pnpm dev
```

## Quality Checks

Run these before committing:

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
pnpm data:build
```

Rebuild only the hashed audio manifest from existing `.opus` files:

```bash
pnpm audio:manifest
```

Generate static Thai pronunciation assets with ElevenLabs (automatically updates `src/data/audio-manifest.json`):

```bash
cp .env.example .env
pnpm audio:list-voices
pnpm audio:generate --voice-id=YOUR_THAI_VOICE_ID
pnpm audio:generate --mode=conversation --voice-id=YOUR_THAI_VOICE_ID
```

The generator uses:

- model: `eleven_v4`
- language code: `th`
- format: `opus_48000_96`

Options:

- `--mode=words|conversation|all` selects which deck to generate. The default is `all`.
- `--only=<id,id>` limits generation to specific study item ids.
- `--force` regenerates files even if they already exist.

Generated files are saved to:

- `public/audio/th/words/<word-id>.opus`
- `public/audio/th/conversation/<conversation-id>.opus`
