// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AboutEditor } from "./about-editor";

afterEach(cleanup);

describe("AboutEditor paste dirty signal", () => {
  it("unhappy: paste still bubbles input/change so Introduction can enable Save", async () => {
    const onFormSignal = vi.fn();
    render(
      <form onInput={onFormSignal} onChange={onFormSignal}>
        <AboutEditor name="about" defaultValue="" min={10} max={200} />
      </form>,
    );
    const area = screen.getByRole("textbox");
    const pasted = "Families looking for a kind match in Bengaluru city.";
    fireEvent.paste(area, {
      clipboardData: { getData: () => pasted },
    });
    await waitFor(() => expect(onFormSignal).toHaveBeenCalled());
    expect((area as HTMLTextAreaElement).value).toContain("Families looking");
  });
});
