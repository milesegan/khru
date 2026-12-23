import {
  type ReactNode,
  type TouchEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import {
  LuCheck,
  LuChevronDown,
  LuEye,
  LuGauge,
  LuHeadphones,
  LuRotateCcw,
  LuStar,
  LuVolume2,
  LuVolumeX,
  LuX,
} from "react-icons/lu";
import {
  attachLightDismissFallback,
  closeModalDialog,
  openModalDialog,
} from "../lib/dialog";
import {
  audioController,
  findActiveTokenIndex,
  getConversationAudioTimings,
  getExampleAudioSrc,
  getExampleAudioTimings,
  getStudyAudioSrc,
} from "../lib/audio";
import { formatIntervalLabel } from "../lib/study";
import type {
  DrillMode,
  StudyEntry,
  StudyMode,
  StudyProgressEntry,
  StudyRating,
  ThaiFontStyle,
  WordToken,
} from "../types";
import { SyllableDecode } from "./SyllableDecode";

type StudyCardProps = {
  item: StudyEntry;
  mode: StudyMode;
  revealed: boolean;
  progressEntry?: StudyProgressEntry;
  drillMode?: DrillMode;
  fontStyle?: ThaiFontStyle;
  playbackRate?: 0.75 | 1;
  autoPlayOnReveal?: boolean;
  showDecodeByDefault?: boolean;
  wordsById?: ReadonlyMap<string, StudyEntry>;
  onReveal: () => void;
  onPlayRewardAudio: () => void;
  onRate: (rating: StudyRating) => void;
  onTogglePlaybackRate?: () => void;
  onUndo?: () => void;
};

type ActionIconButtonProps = {
  ariaLabel: string;
  label: string;
  sublabel?: string;
  shortcut?: string;
  className: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick: () => void;
};

type IntlSegmenterCtor = new (
  locale: string,
  options: { granularity: "word" },
) => {
  segment: (
    input: string,
  ) => Iterable<{ segment: string; isWordLike?: boolean }>;
};

function getFallbackTokens(text: string): WordToken[] {
  const Segmenter = (Intl as typeof Intl & { Segmenter?: IntlSegmenterCtor })
    .Segmenter;

  if (!Segmenter) {
    return [{ text }];
  }

  const words = Array.from(
    new Segmenter("th", { granularity: "word" }).segment(text),
  )
    .filter((segment) => segment.isWordLike !== false)
    .map((segment) => segment.segment.trim())
    .filter(Boolean);

  return words.length > 0 ? words.map((word) => ({ text: word })) : [{ text }];
}

function resolveFontClass(fontStyle: ThaiFontStyle, itemId: string): string {
  if (fontStyle === "loopless") {
    return "thai-font-loopless";
  }
  if (fontStyle === "mix") {
    let hash = 0;
    for (let i = 0; i < itemId.length; i += 1) {
      hash = (hash * 31 + itemId.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 2 === 1 ? "thai-font-loopless" : "thai-font-looped";
  }
  return "thai-font-looped";
}

function renderExampleTokens(
  sentence: string,
  tokens: readonly WordToken[],
  target: string,
  activeTokenIndex: number,
) {
  let cursor = 0;
  const nodes: ReactNode[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const matchIndex = sentence.indexOf(token.text, cursor);
    if (matchIndex > cursor) {
      nodes.push(
        <span key={`gap-${index}`}>{sentence.slice(cursor, matchIndex)}</span>,
      );
    }
    if (matchIndex !== -1) {
      cursor = matchIndex + token.text.length;
    }

    const isTarget = Boolean(target) && token.text === target;
    const isActive = activeTokenIndex === index;
    const className = [
      "spoken-token",
      isActive ? "spoken-token-active" : "",
      isTarget
        ? "font-medium underline decoration-accent/70 underline-offset-4"
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    nodes.push(
      <span
        key={`tok-${index}-${token.text}`}
        className={className}
        data-spoken={isActive ? "true" : undefined}
      >
        {token.text}
      </span>,
    );
  }

  if (cursor < sentence.length) {
    nodes.push(<span key="tail">{sentence.slice(cursor)}</span>);
  }

  return nodes;
}

function ActionIconButton({
  ariaLabel,
  label,
  sublabel,
  shortcut,
  className,
  icon,
  disabled = false,
  onClick,
}: ActionIconButtonProps) {
  return (
    <div className="study-action flex flex-col items-center gap-1.5">
      <button
        type="button"
        className={className}
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
      >
        {icon}
      </button>
      <span
        aria-hidden="true"
        className="flex items-center gap-1 font-mono text-[0.66rem] font-medium uppercase tracking-[0.12em] text-muted"
      >
        <span>{label}</span>
        {sublabel && (
          <span className="normal-case tracking-normal opacity-80">
            · {sublabel}
          </span>
        )}
      </span>
      {shortcut && (
        <kbd
          aria-hidden="true"
          className="hidden rounded-md border border-edge bg-surface px-1.5 py-0.5 font-mono text-[0.64rem] font-medium text-muted md:inline-block"
        >
          {shortcut}
        </kbd>
      )}
    </div>
  );
}

/**
 * Displays the active flashcard with stable geometry, syllable decoding,
 * tappable conversation word glosses, and audio/keyboard/swipe controls.
 */
export function StudyCard({
  item,
  mode,
  revealed,
  progressEntry,
  drillMode = "read",
  fontStyle = "looped",
  playbackRate = 1,
  autoPlayOnReveal = false,
  showDecodeByDefault = false,
  wordsById,
  onReveal,
  onPlayRewardAudio,
  onRate,
  onTogglePlaybackRate,
  onUndo,
}: StudyCardProps) {
  const popoverPrefix = useId();
  const audioSrc = getStudyAudioSrc(mode, item.id);
  const [audioStatus, setAudioStatus] = useState<
    "idle" | "playing" | "retry" | "missing"
  >(() => (audioController.isKnownMissing(audioSrc) ? "missing" : "idle"));
  const [activeHighlight, setActiveHighlight] = useState<{
    kind: "conversation" | "example";
    tokenIndex: number;
  } | null>(null);
  const [showDecode, setShowDecode] = useState(showDecodeByDefault);
  const [exampleOpen, setExampleOpen] = useState(false);
  const [decodePage, setDecodePage] = useState(0);
  const decodePages = Math.ceil((item.syllables?.length ?? 0) / 2);
  const exampleRef = useRef<HTMLDivElement>(null);
  const exampleDialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = exampleDialogRef.current;
    if (!dialog || !exampleOpen) return;
    openModalDialog(dialog);
    return attachLightDismissFallback(dialog, () => setExampleOpen(false));
  }, [exampleOpen]);

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const prevRevealedRef = useRef(revealed);
  const playRequestIdRef = useRef(0);
  const highlightRafRef = useRef<number | null>(null);

  const baseActionButtonClassName =
    "inline-grid h-[3.85rem] w-[3.85rem] place-items-center rounded-2xl border transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-55 md:h-[4.25rem] md:w-[4.25rem]";
  const neutralActionButtonClassName = `${baseActionButtonClassName} studio-surface border-edge bg-surface text-ink hover:-translate-y-0.5 hover:border-accent hover:bg-surface-hover`;
  const primaryActionButtonClassName = `${baseActionButtonClassName} border-ink bg-ink text-paper hover:-translate-y-0.5 hover:opacity-90`;

  const thaiFontClass = resolveFontClass(fontStyle, item.id);
  const tokens =
    mode === "conversation"
      ? item.tokens && item.tokens.length > 0
        ? item.tokens
        : getFallbackTokens(item.thai)
      : [{ text: item.thai }];

  // Vowels and tone marks above/below a consonant do not add horizontal width.
  const wordTextLength = [...item.thai.replace(/\p{Mark}/gu, "")].length;
  const longWordMaxRem = Math.min(7.5, 68 / Math.max(1, wordTextLength));
  const longWordMinRem = Math.max(
    1.75,
    Number((longWordMaxRem / 2.4).toFixed(2)),
  );
  const longWordStyle =
    mode === "words" && wordTextLength > 7
      ? {
          fontSize: `min(var(--word-height-limit, 8.25rem), clamp(${longWordMinRem}rem, ${Math.min(16, 118 / wordTextLength)}cqi, ${longWordMaxRem}rem))`,
        }
      : undefined;

  const isListeningPrompt = drillMode === "listen" && !revealed;
  const exampleTokens =
    mode === "words" && item.example
      ? item.example.tokens && item.example.tokens.length > 0
        ? item.example.tokens
        : getFallbackTokens(item.example.thai)
      : [];

  function stopHighlightTracking() {
    if (highlightRafRef.current !== null) {
      cancelAnimationFrame(highlightRafRef.current);
      highlightRafRef.current = null;
    }
    setActiveHighlight(null);
  }

  function startHighlightTracking(
    kind: "conversation" | "example",
    src: string,
    timings: readonly number[] | undefined,
  ) {
    stopHighlightTracking();
    if (!timings || timings.length === 0) {
      return;
    }

    const tick = () => {
      const state = audioController.getPlaybackState();
      if (!state.playing || state.src !== src) {
        highlightRafRef.current = null;
        setActiveHighlight(null);
        return;
      }

      const tokenIndex = findActiveTokenIndex(timings, state.currentTime);
      setActiveHighlight((prev) =>
        prev?.kind === kind && prev.tokenIndex === tokenIndex
          ? prev
          : { kind, tokenIndex },
      );
      highlightRafRef.current = requestAnimationFrame(tick);
    };

    const initialState = audioController.getPlaybackState();
    if (initialState.playing && initialState.src === src) {
      setActiveHighlight({
        kind,
        tokenIndex: findActiveTokenIndex(timings, initialState.currentTime),
      });
      if (typeof requestAnimationFrame === "function") {
        highlightRafRef.current = requestAnimationFrame(tick);
      }
    }
  }

  useEffect(() => {
    const unsubscribe = audioController.onSpeechEnded(() => {
      stopHighlightTracking();
      setAudioStatus((prev) => (prev === "playing" ? "idle" : prev));
    });

    return () => {
      unsubscribe();
      stopHighlightTracking();
      audioController.stopSpeech();
    };
  }, [audioSrc]);

  async function handlePlayAudio() {
    if (audioStatus === "missing") {
      return;
    }

    stopHighlightTracking();
    const requestId = (playRequestIdRef.current += 1);
    setAudioStatus("playing");
    const result = await audioController.playSpeech(audioSrc, playbackRate);
    if (playRequestIdRef.current !== requestId) {
      return;
    }
    if (result.status === "missing") {
      setAudioStatus("missing");
    } else if (result.status === "transient-error") {
      setAudioStatus("retry");
    } else if (result.status === "aborted") {
      setAudioStatus("idle");
    } else if (mode === "conversation") {
      startHighlightTracking(
        "conversation",
        audioSrc,
        getConversationAudioTimings(item.id),
      );
    }
  }

  async function handlePlayWordGloss(wordId: string) {
    stopHighlightTracking();
    setAudioStatus((prev) => (prev === "playing" ? "idle" : prev));
    await audioController.playSpeech(
      getStudyAudioSrc("words", wordId),
      playbackRate,
    );
  }

  async function handlePlayExample() {
    if (!item.example) {
      return;
    }
    stopHighlightTracking();
    setAudioStatus((prev) => (prev === "playing" ? "idle" : prev));
    const requestId = (playRequestIdRef.current += 1);
    const exampleSrc = getExampleAudioSrc(item.id, item.example);
    const result = await audioController.playSpeech(exampleSrc, playbackRate);
    if (playRequestIdRef.current !== requestId) {
      return;
    }
    if (result.status === "playing") {
      startHighlightTracking(
        "example",
        exampleSrc,
        getExampleAudioTimings(item.id, item.example),
      );
    }
  }

  const triggerAutoPlay = useEffectEvent(() => {
    void handlePlayAudio();
  });

  useEffect(() => {
    const wasRevealed = prevRevealedRef.current;
    prevRevealedRef.current = revealed;

    if (!wasRevealed && revealed && autoPlayOnReveal) {
      triggerAutoPlay();
    }
  }, [revealed, autoPlayOnReveal]);

  function handleRate(rating: StudyRating) {
    if (rating === "known") {
      onPlayRewardAudio();
    }
    onRate(rating);
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    const key = event.key.toLowerCase();
    if (
      document.querySelector("dialog[open]") &&
      !(key === "e" && exampleDialogRef.current?.open)
    ) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (target && ["SELECT", "INPUT", "TEXTAREA"].includes(target.tagName)) {
      return;
    }

    const isInteractiveButton = Boolean(
      target?.closest("button, a, [role='button']"),
    );

    if (key === "p") {
      event.preventDefault();
      void handlePlayAudio();
      return;
    }

    if (key === "s" && onTogglePlaybackRate) {
      event.preventDefault();
      onTogglePlaybackRate();
      return;
    }

    if (key === "z" && onUndo) {
      event.preventDefault();
      onUndo();
      return;
    }

    if (key === "e" && revealed && mode === "words" && item.example) {
      event.preventDefault();
      if (!exampleRef.current?.getClientRects().length) {
        setExampleOpen(true);
      }
      void handlePlayExample();
      return;
    }

    if (
      key === "d" &&
      revealed &&
      item.syllables &&
      item.syllables.length > 0
    ) {
      event.preventDefault();
      setShowDecode((prev) => !prev);
      return;
    }

    if (!revealed) {
      if (
        (event.key === " " || event.key === "Enter") &&
        !isInteractiveButton
      ) {
        event.preventDefault();
        onReveal();
      } else if (key === "3") {
        event.preventDefault();
        handleRate("known");
      }
      return;
    }

    if (key === "1") {
      event.preventDefault();
      handleRate("again");
    } else if (
      key === "2" ||
      ((event.key === " " || event.key === "Enter") && !isInteractiveButton)
    ) {
      event.preventDefault();
      handleRate("okay");
    } else if (key === "3") {
      event.preventDefault();
      handleRate("known");
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleTouchStart(event: TouchEvent) {
    const touch = event.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: TouchEvent) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || !revealed) return;

    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (Math.abs(dx) < 64 || dy > 48) {
      return;
    }

    if (dx < 0) {
      handleRate("again");
    } else {
      handleRate("okay");
    }
  }

  const audioAriaLabel =
    audioStatus === "missing"
      ? `Audio unavailable for ${item.thai}`
      : audioStatus === "retry"
        ? `Retry pronunciation for ${item.thai}`
        : audioStatus === "playing"
          ? `Replay pronunciation for ${item.thai}`
          : `Play pronunciation for ${item.thai}`;

  const audioLabel =
    audioStatus === "missing"
      ? "No audio"
      : audioStatus === "retry"
        ? "Retry"
        : audioStatus === "playing"
          ? "Replay"
          : "Listen";

  const audioIcon =
    audioStatus === "missing" ? (
      <LuVolumeX aria-hidden="true" />
    ) : (
      <LuVolume2 aria-hidden="true" />
    );

  const againInterval = formatIntervalLabel(progressEntry, "again");
  const okayInterval = formatIntervalLabel(progressEntry, "okay");
  const knownInterval = formatIntervalLabel(progressEntry, "known");

  const isExamplePlaying = activeHighlight?.kind === "example";

  const audioButton = (
    <ActionIconButton
      ariaLabel={audioAriaLabel}
      label={audioLabel}
      shortcut="P"
      className={`${baseActionButtonClassName} studio-surface text-[1.4rem] text-accent hover:-translate-y-0.5 hover:border-accent md:text-[1.5rem] ${
        audioStatus === "playing"
          ? "border-accent bg-accent-soft/60"
          : "border-edge bg-surface hover:bg-surface-hover"
      }`}
      icon={audioIcon}
      onClick={() => void handlePlayAudio()}
      disabled={audioStatus === "missing"}
    />
  );

  const knownButton = (
    <ActionIconButton
      ariaLabel="Rate as easy"
      label="Easy"
      sublabel={knownInterval}
      shortcut="3"
      className={`${baseActionButtonClassName} studio-surface border-edge bg-surface text-[1.35rem] text-ink hover:-translate-y-0.5 hover:border-success hover:bg-surface-hover hover:text-success md:text-[1.45rem]`}
      icon={<LuStar aria-hidden="true" />}
      onClick={() => handleRate("known")}
    />
  );

  const example = mode === "words" && item.example && (
    <div
      ref={exampleRef}
      data-testid="study-card-example"
      className={`study-example studio-surface mt-1 flex w-full max-w-2xl items-center gap-3.5 rounded-2xl border bg-surface px-4 py-2.5 text-left transition-colors duration-150 ${
        isExamplePlaying ? "border-accent/70" : "border-edge"
      }`}
    >
      <button
        type="button"
        aria-label={`Play example sentence ${item.example.thai}`}
        onClick={() => void handlePlayExample()}
        className={`inline-grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          isExamplePlaying
            ? "border-accent bg-accent-soft text-accent"
            : "border-edge bg-paper text-accent hover:border-accent hover:bg-surface-hover"
        }`}
      >
        <LuVolume2 aria-hidden="true" className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <p
          className={`m-0 text-xl leading-snug text-ink md:text-2xl ${thaiFontClass}`}
        >
          {renderExampleTokens(
            item.example.thai,
            exampleTokens,
            item.thai,
            activeHighlight?.kind === "example"
              ? activeHighlight.tokenIndex
              : -1,
          )}
        </p>
        <p className="mt-0.5 mb-0 flex flex-wrap items-baseline gap-x-2 text-sm md:text-base">
          <span className="font-mono text-[0.82rem] text-muted md:text-sm">
            {item.example.transliteration}
          </span>
          <span aria-hidden="true" className="text-edge">
            ·
          </span>
          <span className="text-ink/90">{item.example.meaning}</span>
        </p>
      </div>
      <kbd
        aria-hidden="true"
        className="hidden shrink-0 rounded-md border border-edge bg-paper px-2 py-0.5 font-mono text-xs font-medium text-muted md:inline-block"
      >
        E
      </kbd>
    </div>
  );

  return (
    <article
      className="study-card-stage grid w-full max-w-3xl grid-cols-1 items-center gap-3 text-center"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Prompt */}
      <div className="study-prompt flex flex-col items-center justify-center">
        {isListeningPrompt ? (
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => void handlePlayAudio()}
              disabled={audioStatus === "missing"}
              aria-label={`Listen to prompt (${audioLabel})`}
              className="studio-surface inline-grid h-24 w-24 place-items-center rounded-3xl border-2 border-accent/60 bg-surface text-4xl text-accent transition-transform duration-150 hover:scale-105 hover:border-accent"
            >
              <LuHeadphones aria-hidden="true" />
            </button>
            <p className="m-0 text-sm text-muted">
              Listen carefully, then reveal to check the Thai script.
            </p>
          </div>
        ) : (
          <div
            style={longWordStyle}
            className={`${thaiFontClass} ${
              mode === "conversation"
                ? "thai-conversation-text"
                : "thai-word-text"
            } font-light text-ink transition-colors duration-200`}
          >
            {mode === "conversation" && (
              <span className="sr-only">{item.thai}</span>
            )}
            <span
              data-testid="study-card-thai"
              className={
                mode === "conversation"
                  ? "conversation-thai-line"
                  : "inline-block whitespace-nowrap"
              }
              aria-hidden={
                mode === "conversation" &&
                !tokens.some((t) => t.wordId && wordsById?.has(t.wordId))
                  ? "true"
                  : undefined
              }
            >
              {mode === "conversation"
                ? tokens.map((token, index) => {
                    const linkedWord = token.wordId
                      ? wordsById?.get(token.wordId)
                      : undefined;
                    const dividerClass =
                      index > 0 ? "conversation-thai-word" : "";

                    const isSpoken =
                      activeHighlight?.kind === "conversation" &&
                      activeHighlight.tokenIndex === index;

                    if (!linkedWord) {
                      return (
                        <span
                          key={`${token.text}-${index}`}
                          className={dividerClass || undefined}
                        >
                          <span
                            className={`spoken-token${isSpoken ? " spoken-token-active" : ""}`}
                            data-spoken={isSpoken ? "true" : undefined}
                          >
                            {token.text}
                          </span>
                        </span>
                      );
                    }

                    const popoverId = `${popoverPrefix}-gloss-${index}`;
                    return (
                      <span
                        key={`${token.text}-${index}`}
                        className={`inline-flex items-baseline ${dividerClass}`}
                      >
                        <button
                          type="button"
                          popoverTarget={popoverId}
                          aria-label={`Word gloss for ${token.text}`}
                          data-spoken={isSpoken ? "true" : undefined}
                          className={`spoken-token cursor-pointer border-0 bg-transparent p-0 font-light text-inherit underline decoration-edge/70 decoration-dotted underline-offset-[0.16em] hover:text-accent hover:decoration-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent${isSpoken ? " spoken-token-active" : ""}`}
                        >
                          {token.text}
                        </button>
                      </span>
                    );
                  })
                : item.thai}
            </span>
          </div>
        )}
        {/* Render conversation word gloss popovers outside study-card-thai so
            the Thai text node stays clean for screen readers and text extraction. */}
        {mode === "conversation" &&
          !isListeningPrompt &&
          tokens.map((token, index) => {
            const linkedWord = token.wordId
              ? wordsById?.get(token.wordId)
              : undefined;
            if (!linkedWord) {
              return null;
            }

            const popoverId = `${popoverPrefix}-gloss-${index}`;
            return (
              <div
                key={popoverId}
                id={popoverId}
                popover="auto"
                className="word-gloss-popover text-left text-base leading-normal"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p
                      className={`m-0 text-2xl font-normal text-ink ${thaiFontClass}`}
                    >
                      {linkedWord.thai}
                    </p>
                    <p className="m-0 text-base text-muted">
                      {linkedWord.transliteration}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Play pronunciation for ${linkedWord.thai}`}
                    onClick={() => void handlePlayWordGloss(linkedWord.id)}
                    className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-edge bg-surface text-accent hover:border-accent hover:bg-surface-hover"
                  >
                    <LuVolume2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1.5 mb-0 font-display text-lg font-semibold tracking-[-0.015em] text-ink">
                  {linkedWord.meaning}
                </p>
                {linkedWord.note && (
                  <p className="mt-1 mb-0 text-sm leading-relaxed text-muted">
                    {linkedWord.note}
                  </p>
                )}
              </div>
            );
          })}
      </div>

      {/* Answer and study details */}
      <div
        className="study-answer flex flex-col items-center justify-center gap-2"
        aria-live="polite"
      >
        {revealed ? (
          <div
            data-decoding={showDecode && !!item.syllables?.length}
            className="flex w-full animate-fade-in flex-col items-center gap-1.5"
          >
            <p className="m-0 font-mono text-base tracking-[0.02em] text-muted md:text-lg">
              {item.transliteration}
            </p>
            <p className="study-meaning m-0 font-display text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-ink md:text-[2rem]">
              {item.meaning}
            </p>
            {item.note && (
              <p className="study-note m-0 max-w-[50ch] text-sm leading-snug text-muted md:text-base">
                {item.note}
              </p>
            )}
            {exampleOpen && example ? (
              <dialog
                ref={exampleDialogRef}
                {...({ closedby: "any" } as Record<string, string>)}
                aria-label="Example sentence"
                onTouchStart={(event) => event.stopPropagation()}
                onClose={() => setExampleOpen(false)}
                className="example-dialog m-auto max-h-[94dvh] w-[min(30rem,calc(100%-1.5rem))] rounded-2xl p-4 shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-mono text-xs uppercase tracking-widest text-muted">
                    Example sentence
                  </h2>
                  <button
                    type="button"
                    aria-label="Close example"
                    className="grid size-10 place-items-center rounded-xl border border-edge bg-surface text-muted hover:text-ink"
                    onClick={() => {
                      if (exampleDialogRef.current)
                        closeModalDialog(exampleDialogRef.current);
                      setExampleOpen(false);
                    }}
                  >
                    <LuX aria-hidden="true" />
                  </button>
                </div>
                {example}
              </dialog>
            ) : (
              example
            )}
            {(example || !!item.syllables?.length) && (
              <div className="study-decode flex flex-col items-center gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  {example && (
                    <button
                      type="button"
                      className="example-toggle studio-surface hidden rounded-xl border border-edge bg-surface px-3 py-1 text-sm font-medium text-muted"
                      aria-haspopup="dialog"
                      onClick={() => setExampleOpen(true)}
                    >
                      Example
                    </button>
                  )}
                  {!!item.syllables?.length && (
                    <button
                      type="button"
                      aria-expanded={showDecode}
                      onClick={() => setShowDecode((prev) => !prev)}
                      className="studio-surface inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3.5 py-1 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-ink"
                    >
                      <LuChevronDown
                        aria-hidden="true"
                        className={`h-4 w-4 transition-transform duration-150 ${showDecode ? "rotate-180" : ""}`}
                      />
                      <span>
                        {showDecode ? (
                          <>
                            Hide{" "}
                            <span className="decode-label">
                              syllable decode
                            </span>
                          </>
                        ) : (
                          "Decode syllables"
                        )}
                      </span>
                    </button>
                  )}
                  {showDecode && decodePages > 1 && (
                    <button
                      type="button"
                      className="decode-next studio-surface hidden rounded-xl border border-edge bg-surface px-2 py-1 text-sm text-muted"
                      aria-label="Next syllables"
                      onClick={() =>
                        setDecodePage((decodePage + 1) % decodePages)
                      }
                    >
                      {decodePage + 1}/{decodePages} →
                    </button>
                  )}
                </div>
                {showDecode && item.syllables && (
                  <SyllableDecode
                    page={decodePage}
                    syllables={item.syllables}
                    thaiFontClass={thaiFontClass}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onReveal}
            className="rounded-xl border border-dashed border-edge bg-transparent px-5 py-3 text-sm text-muted transition-colors hover:border-accent/70 hover:text-ink"
          >
            Tap here{" "}
            <span className="hidden md:inline">
              or press{" "}
              <kbd className="font-mono font-semibold text-ink">Space</kbd>{" "}
            </span>
            to reveal
          </button>
        )}
      </div>

      {/* Rating and playback controls */}
      <div className="study-actions flex flex-col items-center gap-3 pt-1">
        <div className="grid grid-flow-col items-start justify-center gap-3 md:gap-5">
          {audioButton}
          {revealed ? (
            <>
              <ActionIconButton
                ariaLabel="Rate as again"
                label="Again"
                sublabel={againInterval}
                shortcut="1"
                className={`${neutralActionButtonClassName} text-[1.4rem] md:text-[1.5rem]`}
                icon={<LuRotateCcw aria-hidden="true" />}
                onClick={() => handleRate("again")}
              />
              <ActionIconButton
                ariaLabel="Rate as okay"
                label="Got it"
                sublabel={okayInterval}
                shortcut="2"
                className={`${primaryActionButtonClassName} text-[1.55rem] md:text-[1.65rem]`}
                icon={<LuCheck aria-hidden="true" />}
                onClick={() => handleRate("okay")}
              />
              {knownButton}
            </>
          ) : (
            <>
              <ActionIconButton
                ariaLabel="Reveal"
                label="Reveal"
                shortcut="Space"
                className={`${primaryActionButtonClassName} text-[1.55rem] md:text-[1.65rem]`}
                icon={<LuEye aria-hidden="true" />}
                onClick={onReveal}
              />
              {knownButton}
            </>
          )}
        </div>

        {onTogglePlaybackRate && (
          <button
            type="button"
            onClick={onTogglePlaybackRate}
            aria-label={`Audio speed ${playbackRate}x, click to toggle`}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 font-mono text-xs font-medium transition-colors ${
              playbackRate === 0.75
                ? "border-accent bg-accent-soft/60 text-accent"
                : "border-edge bg-transparent text-muted hover:border-accent hover:text-ink"
            }`}
          >
            <LuGauge aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{playbackRate === 0.75 ? "0.75× Slow" : "1× Normal"}</span>
          </button>
        )}
      </div>
    </article>
  );
}
