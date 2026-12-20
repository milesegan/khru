import audioManifestData from "../data/audio-manifest.json";
import audioTimingsData from "../data/audio-timings.json";
import type {
  AudioManifest,
  AudioTimings,
  StudyExample,
  StudyMode,
} from "../types";

const audioManifest = audioManifestData as AudioManifest;
const audioTimings = audioTimingsData as AudioTimings;

export function getStudyAudioSrc(mode: StudyMode, itemId: string) {
  const hash = audioManifest[mode]?.[itemId];
  const basePath = `/audio/th/${mode}/${itemId}.opus`;
  return hash ? `${basePath}?v=${hash}` : basePath;
}

export function getExampleAudioSrc(wordId: string, example?: StudyExample) {
  if (example?.conversationId) {
    return getStudyAudioSrc("conversation", example.conversationId);
  }
  const hash = audioManifest.examples?.[wordId];
  const basePath = `/audio/th/examples/${wordId}.opus`;
  return hash ? `${basePath}?v=${hash}` : basePath;
}

export function getConversationAudioTimings(
  itemId: string,
): readonly number[] | undefined {
  return audioTimings.conversation?.[itemId];
}

export function getExampleAudioTimings(
  wordId: string,
  example?: StudyExample,
): readonly number[] | undefined {
  if (example?.conversationId) {
    return audioTimings.conversation?.[example.conversationId];
  }
  return audioTimings.examples?.[wordId];
}

export function findActiveTokenIndex(
  timings: readonly number[],
  currentTime: number,
): number {
  if (timings.length === 0) {
    return -1;
  }
  let active = -1;
  for (let i = 0; i < timings.length; i += 1) {
    if (currentTime >= timings[i]) {
      active = i;
    } else {
      break;
    }
  }
  return active === -1 ? 0 : active;
}

export function getRewardAudioSrc() {
  const hash = audioManifest.ui?.["reward-known"];
  const basePath = "/audio/ui/reward-known.opus";
  return hash ? `${basePath}?v=${hash}` : basePath;
}

export type PlaySpeechResult =
  | { status: "playing" }
  | { status: "aborted" }
  | { status: "missing" }
  | { status: "transient-error" };

/**
 * Dedicated audio controller:
 * - Uses Web Audio API for instant, overlapping UI reward chimes (avoiding Safari
 *   `<audio>` cloneNode hacks while respecting the iOS hardware mute switch).
 * - Uses a managed HTMLAudioElement for Thai pronunciation playback with
 *   playbackRate control, next-card preloading, and retryable error handling.
 */
export class AudioController {
  private speechElement: HTMLAudioElement | null = null;
  private preloadElement: HTMLAudioElement | null = null;
  private currentSrc = "";
  private isSpeechActive = false;
  private playbackToken = 0;
  private missingSrcs = new Set<string>();
  private audioContext: AudioContext | null = null;
  private rewardBufferPromise: Promise<AudioBuffer | null> | null = null;
  private activeEndedListeners = new Set<() => void>();

  private ensureSpeechElement(): HTMLAudioElement | null {
    if (typeof Audio === "undefined") {
      return null;
    }

    if (!this.speechElement) {
      this.speechElement = new Audio();
      this.speechElement.preload = "auto";
      this.speechElement.addEventListener("ended", () => {
        this.isSpeechActive = false;
        this.notifyEnded();
      });
    }

    return this.speechElement;
  }

  private notifyEnded() {
    for (const listener of this.activeEndedListeners) {
      listener();
    }
  }

  onSpeechEnded(listener: () => void): () => void {
    this.activeEndedListeners.add(listener);
    return () => {
      this.activeEndedListeners.delete(listener);
    };
  }

  isKnownMissing(src: string): boolean {
    return this.missingSrcs.has(src);
  }

  getPlaybackState(): { src: string; currentTime: number; playing: boolean } {
    const element = this.speechElement;
    if (!element || !this.currentSrc) {
      return { src: "", currentTime: 0, playing: false };
    }
    return {
      src: this.currentSrc,
      currentTime: Number.isFinite(element.currentTime)
        ? element.currentTime
        : 0,
      playing: this.isSpeechActive && !element.ended,
    };
  }

  preload(src: string) {
    if (!src || this.missingSrcs.has(src) || typeof Audio === "undefined") {
      return;
    }

    if (!this.preloadElement) {
      this.preloadElement = new Audio();
      this.preloadElement.preload = "auto";
    }

    if (this.preloadElement.getAttribute("src") !== src) {
      this.preloadElement.src = src;
    }
  }

  stopSpeech() {
    this.playbackToken += 1;
    this.isSpeechActive = false;
    if (!this.speechElement) {
      return;
    }

    try {
      this.speechElement.pause();
      this.speechElement.currentTime = 0;
    } catch {
      // jsdom does not implement full HTMLMediaElement controls.
    }
    this.notifyEnded();
  }

  async playSpeech(
    src: string,
    playbackRate: number = 1,
  ): Promise<PlaySpeechResult> {
    if (this.missingSrcs.has(src)) {
      return { status: "missing" };
    }

    const element = this.ensureSpeechElement();
    if (!element) {
      return { status: "transient-error" };
    }

    const token = (this.playbackToken += 1);
    try {
      if (this.currentSrc !== src) {
        this.currentSrc = src;
        element.src = src;
      }

      element.playbackRate = playbackRate;
      element.currentTime = 0;
      await element.play();
      if (this.playbackToken === token) {
        this.isSpeechActive = true;
      }
      return { status: "playing" };
    } catch (error) {
      if (this.playbackToken === token) {
        this.isSpeechActive = false;
      }
      if (error instanceof DOMException && error.name === "AbortError") {
        return { status: "aborted" };
      }

      // Distinguish genuine missing/unsupported sources from transient errors
      // (such as NotAllowedError or network hiccups) so transient errors stay retryable.
      const mediaErrorCode = element.error?.code;
      const isMissing =
        mediaErrorCode === 4 /* MEDIA_ERR_SRC_NOT_SUPPORTED */ ||
        (error instanceof DOMException && error.name === "NotSupportedError");

      if (isMissing) {
        this.missingSrcs.add(src);
        return { status: "missing" };
      }

      return { status: "transient-error" };
    }
  }

  async playRewardChime(): Promise<void> {
    const src = getRewardAudioSrc();
    const AudioCtx =
      typeof window !== "undefined"
        ? (window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext)
        : undefined;

    if (AudioCtx && typeof fetch === "function") {
      try {
        if (!this.audioContext) {
          this.audioContext = new AudioCtx();
        }
        if (this.audioContext.state === "suspended") {
          await this.audioContext.resume();
        }

        if (!this.rewardBufferPromise) {
          const ctx = this.audioContext;
          this.rewardBufferPromise = fetch(src)
            .then((response) => {
              if (!response.ok) return null;
              return response.arrayBuffer();
            })
            .then((data) => (data ? ctx.decodeAudioData(data) : null))
            .catch(() => null);
        }

        const buffer = await this.rewardBufferPromise;
        if (buffer && this.audioContext) {
          const source = this.audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioContext.destination);
          source.start(0);
          return;
        }
      } catch {
        // Fall through to HTMLAudioElement fallback.
      }
    }

    if (typeof Audio === "undefined") {
      return;
    }

    try {
      const element = new Audio(src);
      await element.play();
    } catch {
      // Ignore blocked or unavailable UI reward audio.
    }
  }

  resetForTesting() {
    this.stopSpeech();
    this.currentSrc = "";
    this.missingSrcs.clear();
    this.rewardBufferPromise = null;
    this.activeEndedListeners.clear();
  }
}

export const audioController = new AudioController();
