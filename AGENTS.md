# Repository Instructions

## Tooling

- Use `pnpm` for package management in this repo.
- Before committing, make sure the repo is clean under formatting, linting, tests, and build checks.

## Responsive Study Layout

- Keep the study flow usable without page or card scrolling on phones and larger screens.
  Fit the prompt, revealed answer, audio, ratings, session controls, and progress in the
  visible viewport. Adapt to both width and height. Never hide overflow to mask clipping.
- After layout changes, verify in a browser at 320×568, 390×844, phone landscape,
  1280×720, and a large desktop size. Check Words and Conversation in Read and Listen,
  before and after reveal, including long text, examples, syllable decode, and undo.
  Keep Thai marks legible and controls easy to tap. Long browser and settings dialogs
  can scroll independently.
- Simulate browser bars at 320×480 and 568×270. Reveal พฤศจิกายน, open
  Example, and verify the full phrase and audio control fit. Close it and check that
  the same card remains visible. Decode นิทรรศการ and advance a page. Verify only the current syllables
  are visible and neither the document nor the study area gains a scrollbar.

## Required Checks

- Run `pnpm run format:check`.
- Run `pnpm run lint`.
- Run `pnpm run test:run`.
- Run `pnpm run build`.

## TypeScript Versions

- `typescript` is deliberately aliased to the `@typescript/typescript6` shim. TypeScript 7.0
  ships only a `tsc` binary with no JavaScript API, and typescript-eslint refuses to load
  against it, so ESLint and editors need the TS 6 API under the `typescript` name.
- TypeScript 7 is installed as `typescript7`, and provides the `tsc` binary that `build` runs.
- Drop the shim once typescript-eslint supports the TS 7.1 API.

## Commit Hook

- `.githooks/pre-commit` runs `format:check` and `lint` before each commit.
- `pnpm install` wires it up via the `prepare` script (`git config core.hooksPath .githooks`).

## Auto-fix Commands

- Use `pnpm run format` to apply Prettier formatting.
- Use `pnpm run lint:fix` to apply safe ESLint fixes.

## Commit Standard

- Do not create a commit until all required checks pass locally.
- If a change breaks lint or formatting, fix that in the same work before considering the task done.
