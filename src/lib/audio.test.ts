import { describe, expect, it, vi } from "vitest";
import { AudioController, getRewardAudioSrc, getStudyAudioSrc } from "./audio";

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
    const src = "/audio/th/words/chan.opus?v=test";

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
    const src = "/audio/th/words/missing.opus";

    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(
      new DOMException("Not supported", "NotSupportedError"),
    );

    const result = await controller.playSpeech(src, 1);
    expect(result).toEqual({ status: "missing" });
    expect(controller.isKnownMissing(src)).toBe(true);
  });
});
