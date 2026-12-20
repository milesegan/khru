import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildGoogleSynthesizePayload,
  getModesForOption,
  getOutputPath,
  parseArguments,
  readStudyItems,
} from "./generate-thai-audio.mjs";

describe("generate-thai-audio", () => {
  it("defaults to generating audio for all modes", () => {
    expect(parseArguments([]).mode).toBe("all");
    expect(getModesForOption("all")).toEqual(["conversation", "examples"]);
  });

  it("supports selecting conversation-only generation", () => {
    expect(parseArguments(["--mode=conversation"]).mode).toBe("conversation");
    expect(getModesForOption("conversation")).toEqual(["conversation"]);
  });

  it("parses Google TTS provider, voice, and speaking rate options", () => {
    const parsed = parseArguments([
      "--provider=google",
      "--voice=th-TH-Neural2-C",
      "--speaking-rate=0.9",
    ]);
    expect(parsed).toMatchObject({
      provider: "google",
      voiceId: "th-TH-Neural2-C",
      speakingRate: 0.9,
    });
    expect(() => parseArguments(["--provider=unknown"])).toThrow(
      /Unknown provider/,
    );
    expect(() => parseArguments(["--speaking-rate=5"])).toThrow(
      /Invalid speaking rate/,
    );
  });

  it("builds Google Cloud TTS OGG_OPUS synthesize payloads", () => {
    expect(
      buildGoogleSynthesizePayload({
        text: "สวัสดี",
        voiceName: "th-TH-Chirp3-HD-Achernar",
      }),
    ).toEqual({
      input: { text: "สวัสดี" },
      voice: {
        languageCode: "th-TH",
        name: "th-TH-Chirp3-HD-Achernar",
      },
      audioConfig: {
        audioEncoding: "OGG_OPUS",
      },
    });

    expect(
      buildGoogleSynthesizePayload({
        text: "สวัสดี",
        voiceName: "th-TH-Neural2-C",
        speakingRate: 0.9,
      }),
    ).toEqual({
      input: { text: "สวัสดี" },
      voice: {
        languageCode: "th-TH",
        name: "th-TH-Neural2-C",
      },
      audioConfig: {
        audioEncoding: "OGG_OPUS",
        speakingRate: 0.9,
      },
    });
  });

  it("writes files into deck-specific output folders", () => {
    expect(getOutputPath("examples", "chan")).toBe(
      path.join(process.cwd(), "public/audio/th/examples/chan.opus"),
    );
    expect(getOutputPath("conversation", "conv-sawasdee-khrap")).toBe(
      path.join(
        process.cwd(),
        "public/audio/th/conversation/conv-sawasdee-khrap.opus",
      ),
    );
  });

  it("reads items directly from the canonical JSON deck files", async () => {
    const exampleItems = await readStudyItems("examples");
    const convItems = await readStudyItems("conversation");

    expect(exampleItems).toHaveLength(555);
    expect(convItems).toHaveLength(153);
    expect(exampleItems[0]).toMatchObject({
      mode: "examples",
      id: "chan",
      thai: "ฉันเรียนภาษาไทยอยู่",
    });
  });
});
