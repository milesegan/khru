import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { StudyEntry } from "../types";
import { StudyCard } from "./StudyCard";

const sawatdiWord: StudyEntry = {
  id: "sawatdi",
  thai: "สวัสดี",
  transliteration: "sà-wàt-di",
  meaning: "hello",
  note: "Standard Thai greeting.",
  difficulty: 1,
  tags: ["greeting"],
};

const khrapWord: StudyEntry = {
  id: "khrap",
  thai: "ครับ",
  transliteration: "khráp",
  meaning: "polite particle (male speaker)",
  note: "Used at the end of polite sentences.",
  difficulty: 1,
  tags: ["politeness"],
};

const wordsById = new Map<string, StudyEntry>([
  [sawatdiWord.id, sawatdiWord],
  [khrapWord.id, khrapWord],
]);

describe("StudyCard", () => {
  it("renders the active card details, interval previews, and primary actions", async () => {
    const user = userEvent.setup();

    render(
      <StudyCard
        item={{
          id: "conv-sawasdee-khrap",
          thai: "สวัสดีครับ",
          transliteration: "sà-wàt-di khráp",
          meaning: "Hello. (male speaker)",
          note: "ครับ is the polite particle used by male speakers.",
          difficulty: 1,
          tags: ["greetings"],
          tokens: [
            { text: "สวัสดี", wordId: "sawatdi" },
            { text: "ครับ", wordId: "khrap" },
          ],
          syllables: [
            {
              thai: "ส",
              roman: "sà",
              tone: "low",
              consonantClass: "high",
              ending: "dead",
              vowelLength: "short",
            },
          ],
        }}
        mode="conversation"
        revealed={true}
        wordsById={wordsById}
        onReveal={vi.fn()}
        onPlayRewardAudio={vi.fn()}
        onRate={vi.fn()}
      />,
    );

    expect(screen.getByText("Hello. (male speaker)")).toBeInTheDocument();
    expect(
      screen.getByText(/polite particle used by male speakers/i),
    ).toBeInTheDocument();
    const playButton = screen.getByRole("button", {
      name: "Play pronunciation for สวัสดีครับ",
    });
    expect(playButton).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Rate as again" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Rate as okay" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Rate as easy" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent(
      "สวัสดีครับ",
    );
    expect(
      screen.getByRole("button", { name: "Word gloss for สวัสดี" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Play pronunciation for สวัสดี",
        hidden: true,
      }),
    ).toBeInTheDocument();

    await user.click(playButton);
    expect(
      screen
        .getByTestId("study-card-thai")
        .querySelector('[data-spoken="true"]'),
    ).toHaveTextContent("สวัสดี");
  });

  it("toggles precomputed syllable and tone breakdowns on reveal", async () => {
    const user = userEvent.setup();

    render(
      <StudyCard
        item={{
          id: "chan",
          thai: "ฉัน",
          transliteration: "chǎn",
          meaning: "I; me",
          note: "",
          difficulty: 1,
          tags: ["pronoun"],
          syllables: [
            {
              thai: "ฉัน",
              roman: "chǎn",
              tone: "rising",
              consonantClass: "high",
              ending: "live",
              vowelLength: "short",
            },
          ],
        }}
        mode="words"
        revealed={true}
        onReveal={vi.fn()}
        onPlayRewardAudio={vi.fn()}
        onRate={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("syllable-decode")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /decode syllables/i }));

    const decode = screen.getByTestId("syllable-decode");
    expect(decode).toHaveTextContent("Rising");
    expect(decode).toHaveTextContent("high class · live");
  });

  it("opens and replays an example with E while blocking card shortcuts", async () => {
    const user = userEvent.setup();
    const onRate = vi.fn();
    const onUndo = vi.fn();
    render(
      <StudyCard
        item={{
          ...sawatdiWord,
          example: {
            thai: "สวัสดีครับ",
            transliteration: "sà-wàt-dii khráp",
            meaning: "Hello.",
          },
        }}
        mode="words"
        revealed
        onReveal={vi.fn()}
        onPlayRewardAudio={vi.fn()}
        onRate={onRate}
        onUndo={onUndo}
      />,
    );

    await user.keyboard("e");
    expect(
      screen.getByRole("dialog", { name: "Example sentence" }),
    ).toBeVisible();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    await user.keyboard("e123z");
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
    expect(onRate).not.toHaveBeenCalled();
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("opens the example without losing the current syllable page", async () => {
    const user = userEvent.setup();
    render(
      <StudyCard
        item={{
          ...sawatdiWord,
          example: {
            thai: "สวัสดีครับ",
            transliteration: "sà-wàt-dii khráp",
            meaning: "Hello.",
          },
          syllables: [
            { thai: "ส", roman: "sà", tone: "low" },
            { thai: "วัส", roman: "wàt", tone: "low" },
            { thai: "ดี", roman: "dii", tone: "mid" },
          ],
        }}
        mode="words"
        revealed
        onReveal={vi.fn()}
        onPlayRewardAudio={vi.fn()}
        onRate={vi.fn()}
      />,
    );

    const example = screen.getByRole("button", { name: "Example" });
    await user.click(screen.getByRole("button", { name: "Decode syllables" }));
    const next = screen.getByRole("button", { name: "Next syllables" });
    expect(next).toHaveTextContent("1/2");
    await user.click(next);
    expect(next).toHaveTextContent("2/2");
    expect(screen.getByText("dii").closest("[data-current]")).toHaveAttribute(
      "data-current",
      "true",
    );
    await user.click(example);
    const dialog = screen.getByRole("dialog", { name: "Example sentence" });
    expect(dialog).toHaveTextContent("สวัสดีครับ");
    expect(dialog).toHaveTextContent("sà-wàt-dii khráp");
    expect(dialog).toHaveTextContent("Hello.");
    await user.click(screen.getByRole("button", { name: "Close example" }));
    expect(dialog).not.toBeInTheDocument();
    expect(next).toHaveTextContent("2/2");
    await user.click(next);
    expect(next).toHaveTextContent("1/2");
    await user.click(
      screen.getByRole("button", { name: "Hide syllable decode" }),
    );
  });

  it("hides the Thai script before reveal in Listen drill mode", () => {
    render(
      <StudyCard
        item={{
          id: "chan",
          thai: "ฉัน",
          transliteration: "chǎn",
          meaning: "I; me",
          note: "",
          difficulty: 1,
          tags: ["pronoun"],
        }}
        mode="words"
        drillMode="listen"
        revealed={false}
        onReveal={vi.fn()}
        onPlayRewardAudio={vi.fn()}
        onRate={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("study-card-thai")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /listen to prompt/i }),
    ).toBeInTheDocument();
  });

  it("supports keyboard drilling: space reveals, digits self-grade, and Easy commits immediately", async () => {
    const user = userEvent.setup();
    const onReveal = vi.fn();
    const onRate = vi.fn();
    const onPlayRewardAudio = vi.fn();

    const { rerender } = render(
      <StudyCard
        item={{
          id: "chan",
          thai: "ฉัน",
          transliteration: "chǎn",
          meaning: "I; me",
          note: "",
          difficulty: 1,
          tags: ["pronoun"],
        }}
        mode="words"
        revealed={false}
        onReveal={onReveal}
        onPlayRewardAudio={onPlayRewardAudio}
        onRate={onRate}
      />,
    );

    await user.keyboard(" ");
    expect(onReveal).toHaveBeenCalledTimes(1);

    rerender(
      <StudyCard
        item={{
          id: "chan",
          thai: "ฉัน",
          transliteration: "chǎn",
          meaning: "I; me",
          note: "",
          difficulty: 1,
          tags: ["pronoun"],
        }}
        mode="words"
        revealed={true}
        onReveal={onReveal}
        onPlayRewardAudio={onPlayRewardAudio}
        onRate={onRate}
      />,
    );

    await user.keyboard("1");
    expect(onRate).toHaveBeenLastCalledWith("again");

    await user.keyboard("2");
    expect(onRate).toHaveBeenLastCalledWith("okay");

    await user.keyboard("3");
    expect(onPlayRewardAudio).toHaveBeenCalledTimes(1);
    expect(onRate).toHaveBeenLastCalledWith("known");
  });

  it("renders a contextual example sentence with audio playback on word reveal", async () => {
    const user = userEvent.setup();
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play");

    render(
      <StudyCard
        item={{
          id: "hiu",
          thai: "หิว",
          transliteration: "hǐu",
          meaning: "hungry",
          note: "Rising tone.",
          difficulty: 1,
          tags: ["feeling"],
          example: {
            thai: "วันนี้หิวมากเลย",
            transliteration: "wan níi hǐu mâak loei",
            meaning: "I'm really hungry today.",
            tokens: [
              { text: "วันนี้" },
              { text: "หิว" },
              { text: "มาก" },
              { text: "เลย" },
            ],
          },
        }}
        mode="words"
        revealed={true}
        onReveal={vi.fn()}
        onPlayRewardAudio={vi.fn()}
        onRate={vi.fn()}
      />,
    );

    const example = screen.getByTestId("study-card-example");
    expect(example).toHaveTextContent("วันนี้หิวมากเลย");
    expect(example).toHaveTextContent("I'm really hungry today.");

    // jsdom has no layout. Give the inline example a visible rectangle.
    const rect = new DOMRect(0, 0, 480, 100);
    vi.spyOn(example, "getClientRects").mockReturnValue(
      Object.assign([rect], {
        item: (index: number) => (index === 0 ? rect : null),
      }),
    );
    await user.keyboard("e");
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Play example sentence วันนี้หิวมากเลย",
      }),
    );
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(example.querySelector('[data-spoken="true"]')).toHaveTextContent(
      "วันนี้",
    );
  });
});
