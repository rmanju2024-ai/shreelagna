// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallAppMenuItem, InstallAppRoot } from "./install-app";

afterEach(cleanup);

beforeEach(() => {
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: undefined });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

describe("Install app", () => {
  it("installs from the menu when the phone offers it", async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    const userChoice = Promise.resolve({ outcome: "accepted" });
    render(
      <InstallAppRoot>
        <InstallAppMenuItem />
      </InstallAppRoot>,
    );
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice }));
    });
    fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    expect(prompt).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
