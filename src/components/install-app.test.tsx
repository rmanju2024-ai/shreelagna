// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallAppMenuItem, InstallAppRoot } from "./install-app";

afterEach(cleanup);

const nativeUserAgent = navigator.userAgent;
const showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute("open", ""); });
const close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute("open"); });

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: nativeUserAgent });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: undefined });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: showModal });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: close });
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

function showMenu() {
  return render(<InstallAppRoot><InstallAppMenuItem /></InstallAppRoot>);
}

async function offerInstall(prompt: () => Promise<void>, outcome = "accepted") {
  await act(async () => {
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt, userChoice: Promise.resolve({ outcome }),
    }));
  });
}

describe("Install app", () => {
  it("only confirms installation after the browser reports success", async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    showMenu();
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    await offerInstall(prompt);
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => { window.dispatchEvent(new Event("appinstalled")); });
    expect(screen.getByRole("status").textContent).toContain("Marriage Connect installed");
  });

  it("offers Safari instructions on iPhone without a native install event", () => {
    Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari" });
    showMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    const guide = screen.getByRole("dialog", { name: /add marriage connect/i });
    expect(guide.textContent).toContain("Share");
    expect(guide.textContent).toContain("Add to Home Screen");
  });

  it("shows a soft iPhone home-screen banner when Safari cannot install natively", async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari" });
    showMenu();
    expect(screen.queryByRole("region", { name: /add to home screen/i })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole("region", { name: /add to home screen/i }).textContent).toContain("Share");
    fireEvent.click(screen.getByRole("button", { name: /how to/i }));
    expect(screen.getByRole("dialog").textContent).toContain("Add to Home Screen");
    vi.useRealTimers();
  });

  it("does not show an install control inside the installed iPhone app", () => {
    Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone) Safari" });
    vi.mocked(window.matchMedia).mockImplementation(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    } as unknown as MediaQueryList));
    showMenu();
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
  });

  it("does not re-use a dismissed prompt and leaves manual help available", async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    showMenu();
    await offerInstall(prompt, "dismissed");
    await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: /install app/i })); });
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog").textContent).toContain("Open your browser menu");
  });

  it("offers manual help if the native prompt fails, even if worker registration also failed", async () => {
    const register = vi.fn().mockRejectedValue(new Error("worker unavailable"));
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register } });
    showMenu();
    await offerInstall(vi.fn().mockRejectedValue(new Error("browser declined")));
    await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: /install app/i })); });
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    expect(screen.getByRole("dialog").textContent).toContain("Open your browser menu");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
