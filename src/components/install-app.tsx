"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { NavGlyph } from "@/components/nav-icons";
import { useIsClient } from "@/lib/ui/use-is-client";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

type InstallApi = {
  canInstall: boolean;
  standalone: boolean;
  ios: boolean;
  install: () => Promise<void>;
};

const InstallContext = createContext<InstallApi | null>(null);

export function useInstallApp() {
  return useContext(InstallContext);
}
const HINT_KEY = "sl-install-hint";
const IOS_HINT_KEY = "sl-install-ios-hint";
const STANDALONE_QUERY = "(display-mode: standalone)";

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const touchMac = navigator.maxTouchPoints > 1 && /Macintosh|Mac OS X/.test(ua);
  return /iPad|iPhone|iPod|CriOS|FxiOS|EdgiOS/.test(ua) || touchMac;
}

function isStandalone() {
  return window.matchMedia(STANDALONE_QUERY).matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function subscribeToDisplayMode(onChange: () => void) {
  const display = window.matchMedia(STANDALONE_QUERY);
  display.addEventListener("change", onChange);
  return () => display.removeEventListener("change", onChange);
}

function notStandalone() {
  return false;
}

export function InstallAppRoot({ children }: { children?: React.ReactNode }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const promptRef = useRef<PromptEvent | null>(null);
  const guideRef = useRef<HTMLDialogElement>(null);
  const asking = useRef(false);
  const mounted = useIsClient();
  const standalone = useSyncExternalStore(subscribeToDisplayMode, isStandalone, notStandalone);
  const ios = mounted && isIosDevice();
  const [banner, setBanner] = useState(false);
  const [iosBanner, setIosBanner] = useState(false);
  const [manual, setManual] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showInstalled, setShowInstalled] = useState(false);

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
      promptRef.current = null;
      setPrompt(null);
      setBanner(false);
      setIosBanner(false);
      setInstalled(true);
      setShowInstalled(true);
      guideRef.current?.close();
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
    };
  }, []);

  useEffect(() => {
    if (!mounted || !ios || standalone || installed) {
      setIosBanner(false);
      return;
    }
    let hide = false;
    try {
      hide = localStorage.getItem(IOS_HINT_KEY) === "hide";
    } catch {
      hide = false;
    }
    if (hide) return;
    const timer = window.setTimeout(() => setIosBanner(true), 1800);
    return () => window.clearTimeout(timer);
  }, [mounted, ios, standalone, installed]);

  useEffect(() => {
    if (!showInstalled) return;
    const timer = window.setTimeout(() => setShowInstalled(false), 3500);
    return () => window.clearTimeout(timer);
  }, [showInstalled]);

  const api = useMemo<InstallApi>(
    () => ({
      canInstall: !standalone && !installed && Boolean(prompt || ios || manual),
      standalone,
      ios,
      install: async () => {
        if (asking.current || standalone || installed) return;
        const ready = promptRef.current;
        const guide = guideRef.current;
        if (!ready) {
          if ((ios || manual) && guide && !guide.open) guide.showModal();
          return;
        }
        // A browser install prompt is single-use, even when the member cancels.
        asking.current = true;
        promptRef.current = null;
        setPrompt(null);
        try {
          const [, choice] = await Promise.all([ready.prompt(), ready.userChoice]);
          if (choice.outcome !== "accepted") setManual(true);
        } catch {
          setManual(true);
          if (guide && !guide.open) guide.showModal();
        } finally {
          asking.current = false;
        }
      },
    }),
    [prompt, ios, standalone, installed, manual],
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

  const showBanner = mounted && banner && !standalone && !installed && Boolean(prompt);
  const showIosBanner = mounted && iosBanner && !standalone && !installed && !prompt;

  return (
    <InstallContext.Provider value={api}>
      {children}
      {showBanner
        ? createPortal(
            <div className="install-app-banner" role="region" aria-label="Install app">
              <p>
                <b>Add MarriageConnect.in</b>
                <span>Keep Marriage Connect on your home screen.</span>
              </p>
              <button type="button" className="install-app-go" onClick={() => void api.install()}>
                Install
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
                <span>Open in Safari, then Share → Add to Home Screen for the app icon.</span>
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
                    <li>Open your browser menu.</li>
                    <li>Choose <b>Install app</b> or <b>Add to Home screen</b>, if available.</li>
                  </ol>
                )}
                <form method="dialog">
                  <button type="submit" className="install-app-go">Done</button>
                </form>
              </dialog>
              {showInstalled ? (
                <div className="install-progress" role="status">
                  <b>Marriage Connect installed</b>
                  <span>Open it from your home screen or app launcher.</span>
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
      onClick={() => void api.install()}
    >
      <span className="nav-3d-ico">
        <NavGlyph name="install" />
      </span>
      <span>Install app</span>
    </button>
  );
}
