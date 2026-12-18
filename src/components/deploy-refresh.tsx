"use client";

import { useEffect } from "react";
import { recoverFromResumeFault } from "@/lib/ui/resume-recovery";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const RELOAD_KEY = "mc-deploy-reload";
const MIN_GAP_MS = 20_000;

/** Reloads an app that was open across a deploy, and recovers from stale-bundle errors that never reach an error screen. */
export function DeployRefresh() {
  useEffect(() => {
    let checking = false;

    async function check() {
      if (!BUILD || checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { build?: string };
        if (!data.build || data.build === BUILD) return;
        const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
        if (Date.now() - last < MIN_GAP_MS) return;
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        window.location.reload();
      } catch {
        // Offline or the server is restarting; the next resume checks again.
      } finally {
        checking = false;
      }
    }

    const onError = (event: ErrorEvent) => void recoverFromResumeFault(event.error ?? { message: event.message });
    const onRejection = (event: PromiseRejectionEvent) => void recoverFromResumeFault(event.reason);

    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    const timer = window.setInterval(check, 5 * 60_000);
    void check();
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
