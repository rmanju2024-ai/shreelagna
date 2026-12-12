// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallAppMenuItem, InstallAppRoot } from "./install-app";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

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

describe("Install app — happy path", () => {
  it("keeps the More-menu gesture and confirms only after appinstalled", async () => {
    let resolvePrompt: (() => void) | undefined;
    const prompt = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePrompt = resolve;
        }),
    );
    let resolveChoice: ((value: { outcome: string }) => void) | undefined;
    const userChoice = new Promise<{ outcome: string }>((resolve) => {
      resolveChoice = resolve;
    });
    const closed = vi.fn();
    window.addEventListener("sl-close-nav-menus", closed);
    showMenu();
    await act(async () => {
      window.dispatchEvent(
        Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice }),
      );
    });
    const item = screen.getByRole("menuitem", { name: /install app/i });
    expect(item.getAttribute("data-keep-menu-open")).not.toBeNull();
    await act(async () => {
      fireEvent.click(item);
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(/Finish in your browser/i);
    expect(screen.getByRole("menuitem").textContent).toMatch(/Adding/i);

    await act(async () => {
      resolvePrompt?.();
      resolveChoice?.({ outcome: "accepted" });
      await Promise.resolve();
    });
    expect(screen.getByRole("status").textContent).toMatch(/Adding to your home screen/i);

    await act(async () => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(screen.getByRole("status").textContent).toContain("Marriage Connect is ready");
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    window.removeEventListener("sl-close-nav-menus", closed);
  });

  it("shows a soft iPhone home-screen tip quickly without pretending to install", async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari",
    });
    showMenu();
    expect(screen.queryByRole("region", { name: /add to home screen/i })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole("region", { name: /add to home screen/i }).textContent).toMatch(/No App Store/i);
    fireEvent.click(screen.getByRole("button", { name: /how to/i }));
    expect(screen.getByRole("dialog").textContent).toContain("Add to Home Screen");
  });
});

describe("Install app — unhappy path", () => {
  it("waits for Chrome’s install event so the first Install tap can open the native prompt", async () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
    });
    showMenu();
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    const prompt = vi.fn().mockResolvedValue(undefined);
    await offerInstall(prompt, "accepted");
    const item = screen.getByRole("menuitem", { name: /install app/i });
    await act(async () => {
      fireEvent.click(item);
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens Chrome how-to help only after the native install event never arrives", async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36",
    });
    showMenu();
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.getByRole("menuitem", { name: /install app/i })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    });
    const guide = screen.getByRole("dialog", { name: /add marriage connect/i });
    expect(guide.textContent).toMatch(/three dots/i);
    expect(guide.textContent).toMatch(/Add to Home screen/i);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("does not confirm success when the member dismisses the browser prompt", async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    showMenu();
    await offerInstall(prompt, "dismissed");
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("dialog").textContent).toMatch(/Chrome/i);
    // Native event is spent — do not keep a second Install tap that only opens how-to again.
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it("offers manual help if the native prompt fails, even if worker registration also failed", async () => {
    const register = vi.fn().mockRejectedValue(new Error("worker unavailable"));
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register } });
    showMenu();
    await offerInstall(vi.fn().mockRejectedValue(new Error("browser declined")));
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    });
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    expect(screen.getByRole("dialog").textContent).toMatch(/Chrome/i);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("stops the long wait if the browser never reports appinstalled after Accept", async () => {
    vi.useFakeTimers();
    const prompt = vi.fn().mockResolvedValue(undefined);
    showMenu();
    await offerInstall(prompt, "accepted");
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    });
    expect(screen.getByRole("status").textContent).toMatch(/Adding to your home screen/i);
    await act(async () => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.getByRole("status").textContent).toMatch(/Looking for the app icon/i);
    expect(screen.getByRole("menuitem", { name: /install app/i })).toBeTruthy();
  });

  it("does not show an install control inside the Android app", () => {
    (window as Window & { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    showMenu();
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
    delete (window as Window & { Capacitor?: unknown }).Capacitor;
  });

  it("does not show an install control inside the installed iPhone app", () => {
    Object.defineProperty(navigator, "userAgent", { configurable: true, value: "Mozilla/5.0 (iPhone) Safari" });
    vi.mocked(window.matchMedia).mockImplementation(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    } as unknown as MediaQueryList));
    showMenu();
    expect(screen.queryByRole("menuitem", { name: /install app/i })).toBeNull();
  });

  it("offers Safari instructions on iPhone without a native install event", () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari",
    });
    showMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /install app/i }));
    const guide = screen.getByRole("dialog", { name: /add marriage connect/i });
    expect(guide.textContent).toContain("Share");
    expect(guide.textContent).toContain("Add to Home Screen");
  });
});
