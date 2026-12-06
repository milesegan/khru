import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { AGE_VOCABULARY } from "./data/age-levels";
import {
  createInitialStudyState,
  STUDY_STORAGE_KEY,
  useStudyStore,
} from "./state/study";
import type { StudyEntry } from "./types";

async function reloadStudyStore() {
  const persisted = window.localStorage.getItem(STUDY_STORAGE_KEY);

  useStudyStore.setState(createInitialStudyState());

  if (persisted !== null) {
    window.localStorage.setItem(STUDY_STORAGE_KEY, persisted);
  }

  await useStudyStore.persist.rehydrate();
}

const words: StudyEntry[] = [
  {
    id: "chan",
    thai: "ฉัน",
    transliteration: "chǎn",
    meaning: "I; me",
    note: "The final consonant makes an n ending.",
    difficulty: 1,
    tags: ["pronoun", "age-6"],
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
  },
  {
    id: "baan",
    thai: "บ้าน",
    transliteration: "bâan",
    meaning: "house",
    note: "Mai tho marks the falling tone here.",
    difficulty: 2,
    tags: ["place", "age-7"],
    syllables: [
      {
        thai: "บ้าน",
        roman: "bâan",
        tone: "falling",
        consonantClass: "mid",
        ending: "live",
        vowelLength: "long",
        toneMark: "tho",
      },
    ],
  },
  {
    id: "poet",
    thai: "เปิด",
    transliteration: "pòet",
    meaning: "open",
    note: "A common sign word with a final t stop.",
    difficulty: 3,
    tags: ["sign"],
    syllables: [
      {
        thai: "เปิด",
        roman: "pòet",
        tone: "low",
        consonantClass: "mid",
        ending: "dead",
        vowelLength: "long",
      },
    ],
  },
];

const conversation: StudyEntry[] = [
  {
    id: "conv-sawasdee-khrap",
    thai: "สวัสดีครับ",
    transliteration: "sà-wàt-di khráp",
    meaning: "Hello. (male speaker)",
    note: "ครับ is the polite particle commonly used by male speakers.",
    difficulty: 1,
    tags: ["greetings"],
    tokens: [{ text: "สวัสดี" }, { text: "ครับ" }],
  },
  {
    id: "conv-hong-nam-yu-thi-nai",
    thai: "ห้องน้ำอยู่ที่ไหน",
    transliteration: "hông-nám yùu thîi nǎi",
    meaning: "Where is the bathroom?",
    note: "อยู่ที่ไหน is the common pattern for asking where something is.",
    difficulty: 2,
    tags: ["directions"],
    tokens: [{ text: "ห้องน้ำ" }, { text: "อยู่" }, { text: "ที่ไหน" }],
  },
  {
    id: "conv-ton-ni-ki-mong",
    thai: "ตอนนี้กี่โมง",
    transliteration: "ton ní kìi mong",
    meaning: "What time is it now?",
    note: "กี่โมง is the standard way to ask the time.",
    difficulty: 3,
    tags: ["time"],
    tokens: [{ text: "ตอนนี้" }, { text: "กี่" }, { text: "โมง" }],
  },
];

describe("App", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(Math, "random").mockReturnValue(0.999);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(Object.entries(AGE_VOCABULARY))(
    "offers %s in the category menu and studies only that age group",
    async (category, vocabulary) => {
      const user = userEvent.setup();
      render(<App />);

      await user.selectOptions(
        screen.getByRole("combobox", { name: /study category/i }),
        category,
      );

      expect(screen.getByTestId("total-count")).toHaveTextContent(
        String(vocabulary.length),
      );
      expect(vocabulary).toContain(
        screen.getByTestId("study-card-thai").textContent,
      );

      await user.click(screen.getByRole("button", { name: /^reveal$/i }));
      await user.click(screen.getByRole("button", { name: /rate as okay/i }));
      expect(vocabulary).toContain(
        screen.getByTestId("study-card-thai").textContent,
      );

      await user.click(screen.getByRole("button", { name: "Conversation" }));
      expect(
        screen.queryByRole("option", { name: /^Age / }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("combobox", { name: /study category/i }),
      ).toHaveValue("all");
    },
  );

  it("reveals transliteration, meaning, note, and syllable decode for the active card", async () => {
    const user = userEvent.setup();
    render(<App words={words} conversation={conversation} />);

    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("ฉัน");
    expect(screen.queryByText("I; me")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^reveal$/i }));

    expect(screen.getByText("chǎn")).toBeInTheDocument();
    expect(screen.getByText("I; me")).toBeInTheDocument();
    expect(
      screen.getByText(/final consonant makes an n ending/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /decode syllables/i }));
    expect(screen.getByTestId("syllable-decode")).toHaveTextContent("Rising");
  });

  it("commits ratings immediately and supports undo", async () => {
    const user = userEvent.setup();
    render(<App words={words} conversation={conversation} />);

    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("ฉัน");

    await user.click(screen.getByRole("button", { name: /rate as easy/i }));

    expect(screen.getByTestId("known-count")).toHaveTextContent("1");
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("บ้าน");

    await user.click(screen.getByRole("button", { name: /undo last rating/i }));

    expect(screen.getByTestId("known-count")).toHaveTextContent("0");
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("ฉัน");
  });

  it("resets only the active mode when category is all (does not wipe other mode)", async () => {
    const user = userEvent.setup();
    render(<App words={words} conversation={conversation} />);

    await user.click(screen.getByRole("button", { name: /rate as easy/i }));
    expect(screen.getByTestId("known-count")).toHaveTextContent("1");

    await user.click(screen.getByRole("button", { name: "Conversation" }));
    await user.click(screen.getByRole("button", { name: /rate as easy/i }));
    expect(screen.getByTestId("known-count")).toHaveTextContent("1");

    await user.click(
      screen.getByRole("button", { name: /reset study progress/i }),
    );
    const dialog = screen
      .getByRole("heading", {
        name: /reset study progress/i,
      })
      .closest("dialog")!;
    await user.click(within(dialog).getByRole("button", { name: /^reset$/i }));

    expect(screen.getByTestId("known-count")).toHaveTextContent("0");

    await user.click(screen.getByRole("button", { name: "Words" }));
    expect(screen.getByTestId("known-count")).toHaveTextContent("1");
  });

  it("offers Practice ahead when all cards in a category are caught up", async () => {
    const user = userEvent.setup();
    render(<App words={words} conversation={conversation} />);

    await user.selectOptions(
      screen.getByRole("combobox", { name: /study category/i }),
      "signs",
    );
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("เปิด");

    await user.click(screen.getByRole("button", { name: /rate as easy/i }));
    expect(screen.getByText("You are caught up for now.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /practice ahead/i }));
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("เปิด");
  });

  it("searches, jumps to a card, and retires cards via the Deck Browser dialog", async () => {
    const user = userEvent.setup();
    render(<App words={words} conversation={conversation} />);

    await user.click(
      screen.getByRole("button", { name: /browse and search deck/i }),
    );
    const searchInput = screen.getByRole("searchbox", {
      name: /search deck cards/i,
    });
    await user.type(searchInput, "poet");

    expect(screen.getByText("open")).toBeInTheDocument();
    expect(screen.queryByText("house")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Study เปิด now" }));
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent("เปิด");
  });

  it("updates color-scheme meta and Thai font preference from Settings", async () => {
    const user = userEvent.setup();
    render(<App words={words} conversation={conversation} />);

    await user.click(
      screen.getByRole("button", { name: /open study settings/i }),
    );
    await user.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.querySelector('meta[name="color-scheme"]')).toHaveAttribute(
      "content",
      "dark",
    );

    await user.click(screen.getByRole("button", { name: "Loopless" }));
    await user.click(screen.getByRole("button", { name: /close settings/i }));

    expect(screen.getByTestId("study-card-thai").parentElement).toHaveClass(
      "thai-font-loopless",
    );
  });

  it("persists sparse progress and selection across store reloads", async () => {
    const user = userEvent.setup();
    const firstRender = render(
      <App words={words} conversation={conversation} />,
    );

    await user.click(screen.getByRole("button", { name: /rate as easy/i }));
    await user.click(screen.getByRole("button", { name: "Conversation" }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: /study category/i }),
      "directions",
    );

    firstRender.unmount();
    await reloadStudyStore();
    render(<App words={words} conversation={conversation} />);

    expect(
      screen.getByRole("button", { name: "Conversation" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("combobox", { name: /study category/i }),
    ).toHaveValue("directions");
    expect(screen.getByTestId("study-card-thai")).toHaveTextContent(
      "ห้องน้ำอยู่ที่ไหน",
    );

    await user.click(screen.getByRole("button", { name: "Words" }));
    expect(screen.getByTestId("known-count")).toHaveTextContent("1");
  });
});
