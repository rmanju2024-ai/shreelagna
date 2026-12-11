import type { InterestThread } from "@/lib/match/interest-status";

/** Client-session memory so Discover peeks keep send/block state across close/reopen. */
const threads = new Map<string, InterestThread>();
const blocked = new Set<string>();

export function rememberPeerThread(profileId: string, thread: InterestThread) {
  const id = String(profileId ?? "").trim();
  if (!id) return;
  if (thread === "none") {
    threads.delete(id);
    return;
  }
  threads.set(id, thread);
}

export function readPeerThread(profileId: string): InterestThread | null {
  const id = String(profileId ?? "").trim();
  if (!id) return null;
  return threads.get(id) ?? null;
}

export function rememberPeerBlocked(profileId: string) {
  const id = String(profileId ?? "").trim();
  if (!id) return;
  blocked.add(id);
  threads.delete(id);
}

export function isPeerBlocked(profileId: string): boolean {
  const id = String(profileId ?? "").trim();
  if (!id) return false;
  return blocked.has(id);
}

/**
 * Prefer fresh server thread, but keep a local send/accept ahead of a stale "none"
 * when the Discover peek remounts from the client router cache.
 */
export function mergePeerThread(server: InterestThread, remembered: InterestThread | null): InterestThread {
  if (!remembered) return server;
  if (server === remembered) return server;
  if (server === "accepted" || server === "received" || server === "closed" || server === "sent") return server;
  if (server === "none" && (remembered === "sent" || remembered === "accepted" || remembered === "received")) {
    return remembered;
  }
  return server;
}
