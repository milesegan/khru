import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildElevenLabsPayload,
  buildGoogleSynthesizePayload,
  buildMarkedSsml,
  generateGoogleAudio,
  getElevenLabsTimings,
  getModesForOption,
  getOutputPath,
  parseArguments,
  parseMarkTimepoints,
  readStudyItems,
} from "./generate-thai-audio.ts";

describe("generate-thai-audio", () => {
  it("keeps short words literal and leaves timed sentences intact", () => {
    expect(
      buildElevenLabsPayload({ mode: "words", thai: "โทร" }),
    ).toMatchObject({
      text: "โทร",
      apply_text_normalization: "off",
    });
    expect(buildElevenLabsPayload({ mode: "words", thai: "หก" }).text).toBe(
      "“หก”",
    );
    expect(
      buildElevenLabsPayload({ mode: "conversation", thai: "เจอกันหกโมงนะ" })
        .text,
    ).toBe("เจอกันหกโมงนะ");
  });

  it("maps ElevenLabs character times to repeated Thai words across spaces", () => {
    const item = { id: "water", thai: "น้ำ น้ำ", tokens: ["น้ำ", "น้ำ"] };
    const alignment = {
      characters: [...item.thai],
      character_start_times_seconds: [0, 0.12, 0.19, 0.33, 0.51, 0.59, 0.68],
    };
    expect(getElevenLabsTimings(item, alignment)).toEqual([0, 0.51]);
    expect(() => getElevenLabsTimings(item, null)).toThrow(/alignment/);
    expect(() =>
      getElevenLabsTimings({ ...item, thai: "น้ำ นำ" }, alignment),
    ).toThrow(/alignment/);
    expect(() =>
      getElevenLabsTimings({ ...item, tokens: ["น้ำ", "ไข่"] }, alignment),
    ).toThrow(/timing/);
    expect(() =>
      getElevenLabsTimings(item, {
        ...alignment,
        character_start_times_seconds: [0, 0, 0, 0, 0, 0, 0],
      }),
    ).toThrow(/timing/);
  });

  it("defaults to generating audio for all modes", () => {
    expect(parseArguments([]).mode).toBe("all");
    expect(getModesForOption("all")).toEqual([
      "words",
      "conversation",
      "examples",
    ]);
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
    expect(
      buildGoogleSynthesizePayload({
        text: "สบายดี แล้วคุณล่ะ",
        tokens: ["สบาย", "ดี", "แล้ว", "คุณ", "ล่ะ"],
        voiceName: "th-TH-Neural2-C",
        speakingRate: 0.85,
      }),
    ).toEqual({
      input: {
        ssml: '<speak><mark name="t0"/>สบาย<mark name="t1"/>ดี <mark name="t2"/>แล้ว<mark name="t3"/>คุณ<mark name="t4"/>ล่ะ</speak>',
      },
      voice: {
        languageCode: "th-TH",
        name: "th-TH-Neural2-C",
      },
      audioConfig: {
        audioEncoding: "OGG_OPUS",
        speakingRate: 0.85,
      },
      enableTimePointing: ["SSML_MARK"],
    });

    expect(buildMarkedSsml("มันใกล้ไหม", ["มัน", "ใกล้", "ไหม"])).toBe(
      '<speak><mark name="t0"/>มัน<mark name="t1"/>ใกล้<mark name="t2"/>ไหม</speak>',
    );

    expect(
      parseMarkTimepoints(
        [
          { markName: "t2", timeSeconds: 0.6138 },
          { markName: "t0", timeSeconds: 0.0149 },
          { markName: "t1", timeSeconds: 0.3 },
        ],
        3,
      ),
    ).toEqual([0.015, 0.3, 0.614]);
  });

  it("rejects incomplete Google timing marks", () => {
    expect(
      parseMarkTimepoints([{ markName: "t0", timeSeconds: 0 }], 2),
    ).toBeNull();
  });

  it("rejects invalid Google timing marks", () => {
    expect(
      parseMarkTimepoints(
        [
          { markName: "t0", timeSeconds: 1 },
          { markName: "t1", timeSeconds: 0.5 },
        ],
        2,
      ),
    ).toBeNull();
    expect(
      parseMarkTimepoints([{ markName: "t0", timeSeconds: -1 }], 1),
    ).toBeNull();
  });

  it("requires valid audio and all expected timings before returning generated audio", async () => {
    const item = {
      mode: "conversation" as const,
      id: "test",
      thai: "น้ำ น้ำ",
      tokens: ["น้ำ", "น้ำ"],
      charCount: 7,
    };
    const params = {
      auth: { apiKey: "test", accessToken: "", projectId: "" },
      voiceName: "th-TH-Neural2-C",
      speakingRate: 0.85,
      item,
    };
    const audio = Buffer.from("OggS");
    const timepoints = [
      { markName: "t0", timeSeconds: 0 },
      { markName: "t1", timeSeconds: 0.5 },
    ];
    const mockFetch = vi.spyOn(globalThis, "fetch");
    try {
      mockFetch.mockResolvedValueOnce(
        Response.json({
          audioContent: audio.toString("base64"),
          timepoints: timepoints.slice(0, 1),
        }),
      );
      await expect(generateGoogleAudio(params)).rejects.toThrow(/timings/);

      mockFetch.mockResolvedValueOnce(
        Response.json({ audioContent: "invalid", timepoints }),
      );
      await expect(generateGoogleAudio(params)).rejects.toThrow(/audio/);

      mockFetch.mockResolvedValueOnce(
        Response.json({ audioContent: audio.toString("base64"), timepoints }),
      );
      await expect(generateGoogleAudio(params)).resolves.toEqual({
        audio,
        timings: [0, 0.5],
      });

      mockFetch.mockResolvedValueOnce(
        Response.json({ problem: "quota" }, { status: 429 }),
      );
      await expect(generateGoogleAudio(params)).rejects.toThrow(/429.*quota/);
    } finally {
      mockFetch.mockRestore();
    }
  });

  it("writes files into deck-specific output folders", () => {
    expect(getOutputPath("words", "chan")).toBe(
      path.join(process.cwd(), "public/audio/th/words/chan.opus"),
    );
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
    const wordItems = await readStudyItems("words");
    const exampleItems = await readStudyItems("examples");
    const convItems = await readStudyItems("conversation");

    expect(wordItems).toHaveLength(750);
    expect(exampleItems).toHaveLength(555);
    expect(convItems).toHaveLength(153);
    expect(wordItems[0]).toMatchObject({
      mode: "words",
      id: "chan",
      thai: "ฉัน",
    });
    expect(exampleItems[0]).toMatchObject({
      mode: "examples",
      id: "chan",
      thai: "ฉันเรียนภาษาไทยอยู่",
    });
    expect(exampleItems[0].tokens?.length).toBeGreaterThan(0);
    expect(convItems[0].tokens?.length).toBeGreaterThan(0);
  });
});
