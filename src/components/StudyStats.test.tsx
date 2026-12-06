import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudyStats } from "./StudyStats";

describe("StudyStats", () => {
  it("renders due, new, mastered, and deck counts with undo and reset", () => {
    render(
      <StudyStats
        totalWords={24}
        knownWords={9}
        dueWords={4}
        newWords={11}
        reviewedWords={13}
        canUndo={true}
        resetLabel="Reset progress for this deck?"
        onUndo={vi.fn()}
        onRequestReset={vi.fn()}
      />,
    );

    expect(screen.getByTestId("due-count")).toHaveTextContent("4");
    expect(screen.getByTestId("new-count")).toHaveTextContent("11");
    expect(screen.getByTestId("known-count")).toHaveTextContent("9");
    expect(screen.getByTestId("total-count")).toHaveTextContent("24");
    expect(
      screen.getByRole("button", { name: "Undo last rating" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Reset study progress" }),
    ).toBeEnabled();
  });

  it("enables reset when cards have been reviewed even if none are mastered", () => {
    render(
      <StudyStats
        totalWords={10}
        knownWords={0}
        reviewedWords={2}
        resetLabel="Reset?"
        onRequestReset={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Reset study progress" }),
    ).toBeEnabled();
  });
});
