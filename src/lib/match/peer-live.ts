import type { InterestThread } from "@/lib/match/interest-status";

/** Client-session memory so Discover peeks keep send/block state across close/reopen. */
const threads = new Map<string, InterestThread>();
const blocked = new Set<string>();

function peerKey(profileId: string, viewerId?: string | null) {
  const them = String(profileId ?? "").trim();
  const me = String(viewerId ?? "").trim();
  if (!them) return "";
  return me ? `${me}:${them}` : them;
}

export function rememberPeerThread(profileId: string, thread: InterestThread, viewerId?: string | null) {
  const id = peerKey(profileId, viewerId);
  if (!id) return;
  if (thread === "none") {
    threads.delete(id);
    return;
  }
  threads.set(id, thread);
}

export function readPeerThread(profileId: string, viewerId?: string | null): InterestThread | null {
  const id = peerKey(profileId, viewerId);
  if (!id) return null;
  return threads.get(id) ?? null;
}

export function rememberPeerBlocked(profileId: string, viewerId?: string | null) {
  const id = peerKey(profileId, viewerId);
  if (!id) return;
  blocked.add(id);
  threads.delete(id);
}

export function isPeerBlocked(profileId: string, viewerId?: string | null): boolean {
  const id = peerKey(profileId, viewerId);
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
