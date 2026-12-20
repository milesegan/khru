import { describe, expect, it, vi } from "vitest";
import {
  AudioController,
  findActiveTokenIndex,
  getConversationAudioTimings,
  getExampleAudioSrc,
  getExampleAudioTimings,
  getRewardAudioSrc,
  getStudyAudioSrc,
} from "./audio";

describe("getStudyAudioSrc", () => {
  it("maps a word id to a content-hashed opus asset path", () => {
    expect(getStudyAudioSrc("words", "chan")).toMatch(
      /^\/audio\/th\/words\/chan\.opus\?v=[0-9a-f]{8}$/,
    );
  });

  it("maps a conversation id to a content-hashed opus asset path", () => {
    expect(getStudyAudioSrc("conversation", "conv-sawasdee-khrap")).toMatch(
      /^\/audio\/th\/conversation\/conv-sawasdee-khrap\.opus\?v=[0-9a-f]{8}$/,
    );
  });

  it("falls back to an unhashed path when an id is not in the manifest", () => {
    expect(getStudyAudioSrc("words", "unlisted-test-id")).toBe(
      "/audio/th/words/unlisted-test-id.opus",
    );
  });
});

describe("getExampleAudioSrc and timings", () => {
  it("maps a custom word example to its hashed example audio and timings", () => {
    expect(getExampleAudioSrc("chan")).toMatch(
      /^\/audio\/th\/examples\/chan\.opus\?v=[0-9a-f]{8}$/,
    );
    expect(getExampleAudioTimings("chan")?.length).toBeGreaterThan(0);
  });

  it("maps a conversation-linked word example to the conversation clip and timings", () => {
    const linkedExample = {
      thai: "มันใกล้ไหม",
      transliteration: "man klâi mǎi",
      meaning: "Is it near?",
      conversationId: "conv-man-klai-mai",
    };
    expect(getExampleAudioSrc("glai-near", linkedExample)).toMatch(
      /^\/audio\/th\/conversation\/conv-man-klai-mai\.opus\?v=[0-9a-f]{8}$/,
    );
    expect(getExampleAudioTimings("glai-near", linkedExample)).toEqual(
      getConversationAudioTimings("conv-man-klai-mai"),
    );
  });

  it("finds the active spoken token index from word mark timestamps", () => {
    const timings = [0.015, 0.3, 0.614];
    expect(findActiveTokenIndex(timings, 0)).toBe(0);
    expect(findActiveTokenIndex(timings, 0.25)).toBe(0);
    expect(findActiveTokenIndex(timings, 0.3)).toBe(1);
    expect(findActiveTokenIndex(timings, 0.7)).toBe(2);
    expect(findActiveTokenIndex([], 0.2)).toBe(-1);
  });
});

describe("getRewardAudioSrc", () => {
  it("maps the reward effect to a content-hashed UI audio asset", () => {
    expect(getRewardAudioSrc()).toMatch(
      /^\/audio\/ui\/reward-known\.opus\?v=[0-9a-f]{8}$/,
    );
  });
});

describe("AudioController", () => {
  it("keeps transient playback errors retryable instead of marking audio missing", async () => {
    const controller = new AudioController();
    const src = "/audio/th/examples/chan.opus?v=test";

    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new DOMException("Blocked", "NotAllowedError"),
    );

    const first = await controller.playSpeech(src, 0.75);
    expect(first).toEqual({ status: "transient-error" });
    expect(controller.isKnownMissing(src)).toBe(false);

    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new DOMException("Interrupted", "AbortError"),
    );
    const aborted = await controller.playSpeech(src, 0.75);
    expect(aborted).toEqual({ status: "aborted" });
    expect(controller.isKnownMissing(src)).toBe(false);

    const third = await controller.playSpeech(src, 0.75);
    expect(third).toEqual({ status: "playing" });
  });

  it("marks NotSupportedError sources as missing", async () => {
    const controller = new AudioController();
    const src = "/audio/th/examples/missing.opus";

    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new DOMException("Not supported", "NotSupportedError"),
    );

    const result = await controller.playSpeech(src, 1);
    expect(result).toEqual({ status: "missing" });
    expect(controller.isKnownMissing(src)).toBe(true);
  });

  it("keeps playback active when an earlier play request aborts after a newer one succeeds", async () => {
    const controller = new AudioController();
    let rejectFirst!: (reason?: unknown) => void;
    const firstPlayPromise = new Promise<void>((_, reject) => {
      rejectFirst = reject;
    });

    vi.mocked(HTMLMediaElement.prototype.play)
      .mockReturnValueOnce(firstPlayPromise)
      .mockResolvedValueOnce(undefined);

    const first = controller.playSpeech("/audio/th/words/chan.opus", 1);
    const second = await controller.playSpeech(
      "/audio/th/examples/chan.opus",
      1,
    );
    expect(second).toEqual({ status: "playing" });
    expect(controller.getPlaybackState().playing).toBe(true);

    rejectFirst(new DOMException("Interrupted", "AbortError"));
    expect(await first).toEqual({ status: "aborted" });
    expect(controller.getPlaybackState()).toMatchObject({
      src: "/audio/th/examples/chan.opus",
      playing: true,
    });
  });
});
