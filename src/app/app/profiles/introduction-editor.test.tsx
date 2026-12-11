// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntroductionEditor } from "./introduction-editor";

const saveAboutIntro = vi.fn();

vi.mock("@/app/app/profiles/actions", () => ({
  saveAboutIntro: (...args: unknown[]) => saveAboutIntro(...args),
  saveIntroChoice: vi.fn(),
}));
vi.mock("@/app/app/profiles/intro-studio", () => ({
  IntroStudio: () => <div data-testid="intro-studio" />,
}));

afterEach(() => {
  cleanup();
  saveAboutIntro.mockReset();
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

describe("Introduction editor — member Personal→Intro→Close flow", () => {
  it("happy: typing About enables Save; after save footer Done uses replace leave", async () => {
    saveAboutIntro.mockResolvedValue({ ok: true });
    render(<IntroductionEditor {...base} />);
    fireEvent.click(screen.getByRole("radio", { name: /words/i }));
    expect(screen.getByRole("link", { name: /^done$/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^save$/i })).toBeNull();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: aboutOk } });
    expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^cancel$/i }).getAttribute("href")).toBe("/app/profiles/p1");

    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => expect(saveAboutIntro).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/saved/i)).toBeTruthy());
    expect(screen.getByRole("link", { name: /^done$/i }).getAttribute("href")).toBe("/app/profiles/p1");
  });

  it("unhappy: paste into About enables Save (not a silent Done leave)", async () => {
    render(<IntroductionEditor {...base} />);
    fireEvent.click(screen.getByRole("radio", { name: /words/i }));
    const area = screen.getByRole("textbox");
    fireEvent.paste(area, {
      clipboardData: { getData: () => aboutOk },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: /^save$/i })).toBeTruthy());
  });

  it("happy: saveAboutIntro warning is shown after a successful save", async () => {
    saveAboutIntro.mockResolvedValue({
      ok: true,
      warning: "Avoid sharing phone numbers in About.",
    });
    render(<IntroductionEditor {...base} />);
    fireEvent.click(screen.getByRole("radio", { name: /words/i }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: aboutOk } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() =>
      expect(screen.getByText(/Avoid sharing phone numbers in About/i)).toBeTruthy(),
    );
  });
});