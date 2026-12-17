// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntroductionEditor } from "./introduction-editor";

const saveAboutIntro = vi.fn();
const saveIntroChoice = vi.fn();
const removeUnpickedIntros = vi.fn().mockResolvedValue({ ok: true });

vi.mock("@/app/app/profiles/actions", () => ({
  saveAboutIntro: (...args: unknown[]) => saveAboutIntro(...args),
  saveIntroChoice: (...args: unknown[]) => saveIntroChoice(...args),
  removeUnpickedIntros: (...args: unknown[]) => removeUnpickedIntros(...args),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/app/profiles/media-studio", () => ({
  IntroStudio: () => <div data-testid="intro-studio" />,
}));

afterEach(() => {
  cleanup();
  saveAboutIntro.mockReset();
  saveIntroChoice.mockReset();
  removeUnpickedIntros.mockReset();
  removeUnpickedIntros.mockResolvedValue({ ok: true });
  sessionStorage.clear();
});

const base = {
  profileId: "p1",
  userId: "u1",
  about: "",
  introShown: null as string | null,
  video: null,
  audio: null,
  self: true,
  cancelHref: "/app/profiles/p1",
};

const aboutOk =
  "We are a warm Bengaluru family seeking a kind life partner for our daughter, with shared values and respect.";

function pick(name: string) {
  fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(name, "i") }));
}

describe("Introduction path", () => {
  it("requires confirm after one or two ways, then blocks Save until that lane is filled", async () => {
    saveAboutIntro.mockResolvedValue({ ok: true });
    saveIntroChoice.mockResolvedValue({ ok: true });
    render(<IntroductionEditor {...base} />);
    expect((screen.getByRole("button", { name: /^confirm$/i }) as HTMLButtonElement).disabled).toBe(true);
    pick("Words");
    fireEvent.click(screen.getByRole("button", { name: /^confirm$/i }));
    expect(screen.getByRole("textbox")).toBeTruthy();
    expect((screen.getByRole("button", { name: /^save$/i }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: aboutOk } });
    expect((screen.getByRole("button", { name: /^save$/i }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => expect(saveAboutIntro).toHaveBeenCalled());
  });

  it("lets a words-only introduction be changed to video and voice", () => {
    render(<IntroductionEditor {...base} about={aboutOk} />);
    expect((screen.getByRole("button", { name: /^save$/i }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("button", { name: /change how you introduce/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /change how you introduce/i }));
    pick("Words");
    pick("Video");
    pick("Voice");
    expect((screen.getByRole("checkbox", { name: /voice/i }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: /words/i }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /^confirm$/i }));
    expect(screen.getAllByTestId("intro-studio")).toHaveLength(2);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(/add the introduction video/i)).toBeTruthy();
  });

  it("does not allow three ways at once", () => {
    render(<IntroductionEditor {...base} />);
    pick("Words");
    pick("Video");
    pick("Voice");
    expect((screen.getByRole("checkbox", { name: /voice/i }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("checkbox", { name: /voice/i }) as HTMLInputElement).checked).toBe(false);
  });
});
