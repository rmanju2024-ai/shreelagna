"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { oauthClientLooksLikeApk } from "@/lib/auth/oauth-in-app";
import { safeNextPath } from "@/lib/auth/safe-next";

function runningInApkWebView() {
  if (typeof window === "undefined") return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  return oauthClientLooksLikeApk(navigator.userAgent);
}

function GmailMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path fill="#EA4335" d="M5 7.2 12 12.5 19 7.2V17a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7.2Z" />
      <path fill="#FBBC05" d="M5 7.2V6.2L12 11.4 19 6.2v1L12 12.5 5 7.2Z" />
      <path fill="#34A853" d="M19 7.2 12 12.5 12 11.4 19 6.2v1.0Z" opacity=".9" />
      <path fill="#4285F4" d="M5 7.2 12 12.5 12 11.4 5 6.2v1.0Z" opacity=".9" />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#4285F4" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.9 6.5l6.5 5.2C41.5 35.4 44 30.1 44 24c0-1.2-.1-2.4-.4-3.5Z" />
      <path fill="#34A853" d="M24 44c5.2 0 9.5-1.7 12.9-4.3l-6.5-5.2A12 12 0 0 1 12.7 28l-6.6 5.1A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.7 28a12 12 0 0 1 0-8l-6.6-5.1a20 20 0 0 0 0 18.2Z" />
      <path fill="#EA4335" d="M24 12c3 0 5.7 1.1 7.8 3.1l5.8-5.7A19.2 19.2 0 0 0 24 4 20 20 0 0 0 6.1 14.9l6.6 5.1A12 12 0 0 1 24 12Z" />
    </svg>
  );
}

export function GoogleSignIn({
  label = "Continue with Google",
  tone = "maroon",
  size = "md",
  next = "/",
  mark = "google",
}: {
  label?: string;
  tone?: "maroon" | "ivory";
  size?: "md" | "lg";
  next?: string;
  mark?: "gmail" | "google";
}) {
  const dest = safeNextPath(next);
  const mounted = useMounted();
  const fromApp = mounted && runningInApkWebView();
  const href = `/auth/google?next=${encodeURIComponent(dest)}${fromApp ? "&app=1" : ""}`;
  const className = [
    tone === "ivory" ? "btn-3d btn-3d-ivory" : "btn-3d btn-3d-maroon",
    size === "lg" ? "btn-3d-lg" : "",
  ].join(" ");

  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (fromApp || !runningInApkWebView()) return;
        event.preventDefault();
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load is intended here
        window.location.href = `/auth/google?next=${encodeURIComponent(dest)}&app=1`;
      }}
    >
      {mark === "google" ? <GoogleMark /> : <GmailMark />}
      {label}
    </a>
  );
}
