/** True when Google already returned inside our APK WebView — do not bounce through Chrome. */
export function oauthAlreadyInApp(userAgent: string | null, requestedWith: string | null): boolean {
  const ua = userAgent ?? "";
  const pack = (requestedWith ?? "").toLowerCase();
  if (pack === "in.marriageconnect.app") return true;
  if (/;\s*wv\)/i.test(ua)) return true;
  if (/capacitor/i.test(ua)) return true;
  return false;
}
