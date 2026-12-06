import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudyControls } from "./StudyControls";

describe("StudyControls", () => {
  it("renders segmented mode buttons, grouped categories, and drill direction", () => {
    render(
      <StudyControls
        mode="conversation"
        category="greetings"
        drillMode="listen"
        categoryOptions={[
          { value: "all", label: "All sentences" },
          { value: "greetings", label: "Greetings", group: "topic" },
        ]}
        categoryCounts={{
          all: { mastered: 2, total: 10 },
          greetings: { mastered: 1, total: 5 },
        }}
        onModeChange={vi.fn()}
        onCategoryChange={vi.fn()}
        onDrillModeChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Conversation" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Words" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      screen.getByRole("combobox", { name: "Study category" }),
    ).toHaveValue("greetings");
    expect(
      screen.getByRole("option", { name: "Greetings (1/5)" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Listen" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
