"use client";

import { createContext, useContext, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { NavGlyph } from "@/components/nav-icons";
import { useIsClient } from "@/lib/ui/use-is-client";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

type InstallPhase = "idle" | "prompting" | "finishing" | "done" | "help";

type InstallApi = {
  canInstall: boolean;
  standalone: boolean;
  ios: boolean;
  busy: boolean;
  install: () => Promise<void>;
};

const InstallContext = createContext<InstallApi | null>(null);

export function useInstallApp() {
  return useContext(InstallContext);
}

const HINT_KEY = "sl-install-hint";
const IOS_HINT_KEY = "sl-install-ios-hint";
const STANDALONE_QUERY = "(display-mode: standalone)";
const CLOSE_MENUS = "sl-close-nav-menus";
/** Browser sometimes never fires appinstalled after Accept — don't leave people waiting. */
const FINISH_WAIT_MS = 8000;
const DONE_TOAST_MS = 4200;
const IOS_BANNER_MS = 500;
/** Chrome often fires beforeinstallprompt a moment after the service worker is ready. */
const PROMPT_FALLBACK_MS = 4500;

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const touchMac = navigator.maxTouchPoints > 1 && /Macintosh|Mac OS X/.test(ua);
  return /iPad|iPhone|iPod|CriOS|FxiOS|EdgiOS/.test(ua) || touchMac;
}

function isNativeShell() {
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function isStandalone() {
  return isNativeShell() || window.matchMedia(STANDALONE_QUERY).matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function subscribeToDisplayMode(onChange: () => void) {
  const display = window.matchMedia(STANDALONE_QUERY);
  display.addEventListener("change", onChange);
  return () => display.removeEventListener("change", onChange);
}

function notStandalone() {
  return false;
}

function closeNavMenus() {
  window.dispatchEvent(new Event(CLOSE_MENUS));
}

function openGuide(guide: HTMLDialogElement | null) {
  if (!guide) return false;
  try {
    if (!guide.open) guide.showModal();
    return true;
  } catch {
    try {
      guide.setAttribute("open", "");
      return true;
    } catch {
      return false;
    }
  }
}

function toastCopy(phase: InstallPhase): { title: string; detail: string } | null {
  if (phase === "prompting") {
    return {
      title: "Finish in your browser",
      detail: "Use the browser window that just opened. Nothing is downloading here.",
    };
  }
  if (phase === "finishing") {
    return {
      title: "Adding to your home screen",
      detail: "This usually takes a moment. You can keep browsing.",
    };
  }
  if (phase === "done") {
    return {
      title: "Marriage Connect is ready",
      detail: "Open it from your home screen or app list anytime.",
    };
  }
  if (phase === "help") {
    return {
      title: "Looking for the app icon?",
      detail: "Check your home screen or app list. Use Install app in More if you still need help.",
    };
  }
  return null;
}

export function InstallAppRoot({ children }: { children?: React.ReactNode }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const promptRef = useRef<PromptEvent | null>(null);
  const guideRef = useRef<HTMLDialogElement>(null);
  const asking = useRef(false);
  const finishTimer = useRef<number | null>(null);
  const mounted = useIsClient();
  const standalone = useSyncExternalStore(subscribeToDisplayMode, isStandalone, notStandalone);
  const ios = mounted && isIosDevice();
  const [banner, setBanner] = useState(false);
  const [iosBanner, setIosBanner] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [phase, setPhase] = useState<InstallPhase>("idle");
  /** After this, offer manual Chrome how-to if the native install event never arrived. */
  const [promptFallback, setPromptFallback] = useState(false);

  const clearFinishWait = () => {
    if (finishTimer.current != null) {
      window.clearTimeout(finishTimer.current);
      finishTimer.current = null;
    }
  };

  const markInstalled = useEffectEvent(() => {
    clearFinishWait();
    promptRef.current = null;
    setPrompt(null);
    setBanner(false);
    setIosBanner(false);
    setInstalled(true);
    setPhase("done");
    guideRef.current?.close();
  });

  useEffect(() => {
    function onPrompt(event: Event) {
      event.preventDefault();
      const next = event as PromptEvent;
      promptRef.current = next;
      setPrompt(next);
      try {
        setBanner(localStorage.getItem(HINT_KEY) !== "hide");
      } catch {
        setBanner(true);
      }
    }
    function onInstalled() {
      markInstalled();
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (navigator.serviceWorker) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Normal browser use still works when installation is unavailable.
      });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      clearFinishWait();
    };
  }, []);

  const iosEligible = mounted && ios && !standalone && !installed;
  const [seenIosEligible, setSeenIosEligible] = useState(iosEligible);
  if (seenIosEligible !== iosEligible) {
    setSeenIosEligible(iosEligible);
    if (!iosEligible) setIosBanner(false);
  }
  const fallbackEligible = mounted && !ios && !standalone && !installed && !prompt;
  const [seenFallbackEligible, setSeenFallbackEligible] = useState(fallbackEligible);
  if (seenFallbackEligible !== fallbackEligible) {
    setSeenFallbackEligible(fallbackEligible);
    if (!fallbackEligible) setPromptFallback(false);
  }

  useEffect(() => {
    if (!iosEligible) return;
    let hide = false;
    try {
      hide = localStorage.getItem(IOS_HINT_KEY) === "hide";
    } catch {
      hide = false;
    }
    if (hide) return;
    const timer = window.setTimeout(() => setIosBanner(true), IOS_BANNER_MS);
    return () => window.clearTimeout(timer);
  }, [iosEligible]);

  useEffect(() => {
    if (!fallbackEligible) return;
    const timer = window.setTimeout(() => setPromptFallback(true), PROMPT_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [fallbackEligible]);

  useEffect(() => {
    if (phase !== "done" && phase !== "help") return;
    const timer = window.setTimeout(() => setPhase("idle"), DONE_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const api = useMemo<InstallApi>(
    () => ({
      // Android: only when Chrome can install in one tap (or after fallback how-to).
      // Avoids "click → how-to → click again" when beforeinstallprompt is still arriving.
      canInstall:
        !standalone
        && !installed
        && (ios
          || Boolean(prompt)
          || promptFallback
          || phase === "prompting"
          || phase === "finishing"),
      standalone,
      ios,
      busy: phase === "prompting" || phase === "finishing",
      install: async () => {
        if (asking.current || standalone || installed) return;
        const ready = promptRef.current;
        const guide = guideRef.current;

        if (!ready) {
          closeNavMenus();
          if (!openGuide(guide)) setPhase("help");
          return;
        }

        // beforeinstallprompt.prompt() must run inside the same user gesture.
        // Call it before menu close / React state updates that can drop activation.
        asking.current = true;
        let prompted: Promise<void>;
        let choice: Promise<{ outcome: string }>;
        try {
          prompted = ready.prompt();
          choice = ready.userChoice;
        } catch {
          asking.current = false;
          promptRef.current = null;
          setPrompt(null);
          closeNavMenus();
          if (!openGuide(guide)) setPhase("help");
          return;
        }

        promptRef.current = null;
        setPrompt(null);
        setPhase("prompting");
        closeNavMenus();

        try {
          const [, result] = await Promise.all([prompted, choice]);
          if (result.outcome === "accepted") {
            setPhase("finishing");
            clearFinishWait();
            finishTimer.current = window.setTimeout(() => {
              setPhase("help");
            }, FINISH_WAIT_MS);
          } else {
            setPhase("idle");
            // Declined once — keep a gentle how-to, don't force a second Install tap.
            if (!openGuide(guide)) setPhase("help");
          }
        } catch {
          setPhase("idle");
          if (!openGuide(guide)) setPhase("help");
        } finally {
          asking.current = false;
        }
      },
    }),
    [standalone, installed, ios, phase, prompt, promptFallback],
  );

  function dismissBanner() {
    setBanner(false);
    try {
      localStorage.setItem(HINT_KEY, "hide");
    } catch {
      /* ignore */
    }
  }

  function dismissIosBanner() {
    setIosBanner(false);
    try {
      localStorage.setItem(IOS_HINT_KEY, "hide");
    } catch {
      /* ignore */
    }
  }

  const showBanner = mounted && banner && !standalone && !installed && Boolean(prompt) && phase === "idle";
  const showIosBanner = mounted && iosBanner && !standalone && !installed && !prompt && phase === "idle";
  const toast = toastCopy(phase);

  return (
    <InstallContext.Provider value={api}>
      {children}
      {showBanner
        ? createPortal(
            <div className="install-app-banner" role="region" aria-label="Install app">
              <p>
                <b>Keep Marriage Connect handy</b>
                <span>Add a home-screen icon. No app store download.</span>
              </p>
              <button type="button" className="install-app-go" onClick={() => void api.install()} disabled={api.busy}>
                Add
              </button>
              <button type="button" className="install-app-skip" onClick={dismissBanner} aria-label="Not now">
                ✕
              </button>
            </div>,
            document.body,
          )
        : null}
      {showIosBanner
        ? createPortal(
            <div className="install-app-banner" role="region" aria-label="Add to Home Screen">
              <p>
                <b>Add to Home Screen</b>
                <span>In Safari: Share → Add to Home Screen. No App Store wait.</span>
              </p>
              <button type="button" className="install-app-go" onClick={() => void api.install()}>
                How to
              </button>
              <button type="button" className="install-app-skip" onClick={dismissIosBanner} aria-label="Not now">
                ✕
              </button>
            </div>,
            document.body,
          )
        : null}
      {mounted
        ? createPortal(
            <>
              <dialog ref={guideRef} className="install-app-card" aria-labelledby="install-app-title">
                <h2 id="install-app-title">Add Marriage Connect to your home screen</h2>
                {ios ? (
                  <ol>
                    <li>If you opened this page inside another app, open it in Safari.</li>
                    <li>Tap <b>Share</b>, then <b>Add to Home Screen</b>.</li>
                    <li>If shown, turn on <b>Open as Web App</b>, then tap <b>Add</b>.</li>
                  </ol>
                ) : (
                  <ol>
                    <li>Tap Chrome’s <b>menu</b> (three dots) at the top right.</li>
                    <li>Choose <b>Install app</b> or <b>Add to Home screen</b>.</li>
                    <li>There is no App Store download — the icon opens this site as an app.</li>
                  </ol>
                )}
                <form method="dialog">
                  <button type="submit" className="install-app-go">Got it</button>
                </form>
              </dialog>
              {toast ? (
                <div className={`install-app-toast is-${phase}`} role="status" aria-live="polite">
                  <b>{toast.title}</b>
                  <span>{toast.detail}</span>
                </div>
              ) : null}
            </>,
            document.body,
          )
        : null}
    </InstallContext.Provider>
  );
}

export function InstallAppMenuItem() {
  const api = useContext(InstallContext);
  if (!api || api.standalone || !api.canInstall) return null;
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className="nav-menu-item"
      data-keep-menu-open=""
      disabled={api.busy}
      onClick={() => void api.install()}
    >
      <span className="nav-3d-ico">
        <NavGlyph name="install" />
      </span>
      <span>{api.busy ? "Adding…" : "Install app"}</span>
    </button>
  );
}

export { CLOSE_MENUS as INSTALL_CLOSE_MENUS };
