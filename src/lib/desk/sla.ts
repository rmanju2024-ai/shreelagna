export const DESK_SLA_MS = 24 * 60 * 60 * 1000;

export const QUEUE_VIEWS = ["open", "closed"] as const;
export type QueueView = (typeof QUEUE_VIEWS)[number];

export function parseQueueView(raw?: string | null): QueueView {
  const value = String(raw ?? "").trim();
  return QUEUE_VIEWS.includes(value as QueueView) ? (value as QueueView) : "open";
}

export function impliedDueAt(createdAt?: string | null, dueAt?: string | null): string | null {
  if (dueAt) return dueAt;
  if (!createdAt) return null;
  const start = Date.parse(createdAt);
  if (!Number.isFinite(start)) return null;
  return new Date(start + DESK_SLA_MS).toISOString();
}

export function isClosedDeskStatus(status?: string | null): boolean {
  const value = String(status ?? "");
  return value === "done" || value === "resolved" || value === "dismissed" || value === "approved" || value === "rejected" || value === "expired" || value === "cancelled" || value === "withdrawn";
}

export function isOverdueCase(input: {
  createdAt?: string | null;
  dueAt?: string | null;
  status?: string | null;
  now?: number;
}): boolean {
  if (isClosedDeskStatus(input.status)) return false;
  const due = impliedDueAt(input.createdAt, input.dueAt);
  if (!due) return false;
  const at = Date.parse(due);
  return Number.isFinite(at) && at < (input.now ?? Date.now());
}

export function fitsQueue(
  row: { assignedTo?: string | null; createdAt?: string | null; dueAt?: string | null; status?: string | null },
  view: QueueView,
): boolean {
  if (view === "closed") return isClosedDeskStatus(row.status);
  return !isClosedDeskStatus(row.status);
}

export function slaChip(input: {
  createdAt?: string | null;
  dueAt?: string | null;
  status?: string | null;
  assignedTo?: string | null;
  now?: number;
}): { label: string; tone: "ok" | "warn" | "late" } {
  if (isClosedDeskStatus(input.status)) return { label: "Closed", tone: "ok" };
  return { label: "Open", tone: "warn" };
}

export function defaultDueIso(from = new Date()): string {
  return new Date(from.getTime() + DESK_SLA_MS).toISOString();
}
