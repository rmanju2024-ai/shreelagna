import { formatIstChatStamp } from "@/lib/time/ist";

export function chatStamp(iso: string | Date, now = Date.now()): string {
  return formatIstChatStamp(iso, now);
}

export function latestByThread<T extends { thread_id: string; created_at: string }>(rows: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) {
    const prev = map.get(row.thread_id);
    if (!prev || prev.created_at < row.created_at) map.set(row.thread_id, row);
  }
  return map;
}

export const DELETED_CHAT_LINE = "This message was deleted";

export function previewText(body: string | null | undefined, max = 42): string {
  const text = (body ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "Open this conversation";
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function chatBodyLine(body: string, deleted?: boolean | string | null): string {
  if (deleted) return DELETED_CHAT_LINE;
  return body;
}

export function countByKey(items: Array<string | null | undefined>): Map<string, number> {
  const map = new Map<string, number>();
  for (const key of items) {
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

export function unreadLabel(count: number): string {
  if (count <= 0) return "";
  if (count > 999) return "999+";
  return String(count);
}

export type UnreadMessage = { thread_id: string; sender_profile_id: string };

/** Incoming lines only. One chat can hold many lines. Own sends never count. */
export function incomingUnread(
  rows: readonly UnreadMessage[],
  myIds: readonly string[],
  visibleThreadIds?: ReadonlySet<string>,
): Map<string, number> {
  const mine = new Set(myIds);
  const perThread = new Map<string, number>();
  for (const row of rows) {
    if (!row.thread_id || mine.has(row.sender_profile_id)) continue;
    if (visibleThreadIds && !visibleThreadIds.has(row.thread_id)) continue;
    perThread.set(row.thread_id, (perThread.get(row.thread_id) ?? 0) + 1);
  }
  return perThread;
}

/** Inbox icon: one unread chat is 1, one waiting interest is 1. */
export function inboxBadgeCount(unreadChats: number, waitingInterests: number): number {
  return Math.max(0, unreadChats) + Math.max(0, waitingInterests);
}

export function waitingInterestCount(
  rows: readonly { from_profile_id: string; to_profile_id: string; status?: string | null }[],
  myIds: readonly string[],
  blocked: ReadonlySet<string>,
): number {
  const mine = new Set(myIds);
  return rows.filter((row) => {
    if (!mine.has(row.to_profile_id) || mine.has(row.from_profile_id)) return false;
    if (blocked.has(row.from_profile_id)) return false;
    return String(row.status ?? "pending") === "pending";
  }).length;
}

/** Newest open thread whose other profile is active; null when none. */
export function pickFirstChat<T extends { id: string; profile_a: string; profile_b: string }>(
  threads: T[],
  myIds: string[],
  others: Map<string, { status?: string | null }>,
): T | null {
  for (const thread of threads) {
    const other = myIds.includes(thread.profile_a) ? thread.profile_b : thread.profile_a;
    if (others.get(other)?.status === "active") return thread;
  }
  return null;
}
