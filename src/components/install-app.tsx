"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavGlyph } from "@/components/nav-icons";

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

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const touchMac = navigator.maxTouchPoints > 1 && /Macintosh|Mac OS X/.test(ua);
  return /iPad|iPhone|iPod|CriOS|FxiOS|EdgiOS/.test(ua) || touchMac;
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function InstallAppRoot({ children }: { children?: React.ReactNode }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const promptRef = useRef<PromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);
  const [banner, setBanner] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setStandalone(isStandalone());
    setIos(isIosDevice());
    try {
      setBanner(localStorage.getItem(HINT_KEY) !== "hide");
    } catch {
      setBanner(true);
    }
    function onPrompt(event: Event) {
      event.preventDefault();
      const next = event as PromptEvent;
      promptRef.current = next;
      setPrompt(next);
    }
    function onInstalled() {
      promptRef.current = null;
      setPrompt(null);
      setStandalone(true);
      setBanner(false);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(() => {
        if (navigator.serviceWorker.controller) return;
        const key = "sl-sw-reload";
        if (sessionStorage.getItem(key) === "1") return;
        sessionStorage.setItem(key, "1");
        window.location.reload();
      });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const api = useMemo<InstallApi>(
    () => ({
      canInstall: Boolean(prompt) && !standalone,
      standalone,
      ios,
      install: async () => {
        const ready = promptRef.current;
        if (!ready) return;
        await ready.prompt();
        const choice = await ready.userChoice;
        if (choice.outcome === "accepted") {
          promptRef.current = null;
          setPrompt(null);
        }
      },
    }),
    [prompt, ios, standalone],
  );

  function dismissBanner() {
    setBanner(false);
    try {
      localStorage.setItem(HINT_KEY, "hide");
    } catch {
      /* ignore */
    }
  }

  const showBanner = mounted && banner && !standalone && (Boolean(prompt) || ios);

  return (
    <InstallContext.Provider value={api}>
      {children}
      {showBanner
        ? createPortal(
            <div className="install-app-banner" role="region" aria-label="Install app">
              <p>
                <b>Add MarriageConnect.in</b>
                <span>Keep the house on your home screen.</span>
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
      className="nav-menu-item"
      onClick={(event) => {
        event.stopPropagation();
        void api.install();
      }}
    >
      <span className="nav-3d-ico">
        <NavGlyph name="install" />
      </span>
      <span>Install app</span>
    </button>
  );
}
