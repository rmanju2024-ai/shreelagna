export function safeNextPath(next: string | null | undefined, fallback = "/") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  const path = next.split("?")[0] || "/";
  // Never bounce OAuth/`?next=` onto login itself (Close/history traps).
  if (path === "/login" || path.startsWith("/auth/")) return fallback;
  return next;
}
