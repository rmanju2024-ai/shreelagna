// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallAppMenuItem, InstallAppRoot } from "./install-app";

afterEach(cleanup);

beforeEach(() => {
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
  it("installs from the menu when the phone offers it", () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    const userChoice = Promise.resolve({ outcome: "accepted" });
    render(
      <InstallAppRoot>
        <InstallAppMenuItem />
      </InstallAppRoot>,
    );
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt, userChoice }));
    fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    expect(prompt).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
