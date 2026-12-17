import { OPEN_VERIFICATION_STATUSES } from "@/lib/verification/member-cases";

/** Desk queue filters — open work first; closed outcomes kept for lookup. */
export const DESK_VERIFY_FILTERS = [
  { id: "open", label: "Open" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All statuses" },
] as const;

export type DeskVerifyFilter = (typeof DESK_VERIFY_FILTERS)[number]["id"];

/** Outcomes staff may set when reviewing a case (member owns request/appeal/withdraw). */
export const DESK_VERIFY_DECISIONS = [
  { id: "in_review", label: "In review" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "expired", label: "Expired" },
] as const;

export type DeskVerifyDecision = (typeof DESK_VERIFY_DECISIONS)[number]["id"];

const CLOSED_FILTER = ["withdrawn", "expired"] as const;

export function parseDeskVerifyFilter(raw: unknown): DeskVerifyFilter {
  const value = String(raw ?? "open");
  if (value === "requested" || value === "in_review" || value === "appealed") return "open";
  if (value === "withdrawn" || value === "expired") return "closed";
  return DESK_VERIFY_FILTERS.some((item) => item.id === value) ? (value as DeskVerifyFilter) : "open";
}

export function isDeskVerifyDecision(value: string): value is DeskVerifyDecision {
  return DESK_VERIFY_DECISIONS.some((item) => item.id === value);
}

export function deskVerifyStatusLabel(status: string) {
  if (status === "requested") return "Requested";
  if (status === "in_review") return "In review";
  if (status === "appealed") return "Appealed";
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "withdrawn") return "Withdrawn";
  if (status === "expired") return "Expired";
  return status.replace(/_/g, " ");
}

export function deskVerifyFilterLabel(filter: DeskVerifyFilter) {
  return DESK_VERIFY_FILTERS.find((item) => item.id === filter)?.label ?? "Open";
}

/** Apply the desk queue filter onto a Supabase cases query. */
export function applyDeskVerifyFilter<T extends { eq: (column: string, value: string) => unknown; in: (column: string, values: string[]) => unknown }>(
  query: T,
  filter: DeskVerifyFilter,
): T {
  if (filter === "all") return query;
  if (filter === "open") return query.in("status", [...OPEN_VERIFICATION_STATUSES]) as T;
  if (filter === "closed") return query.in("status", [...CLOSED_FILTER]) as T;
  if (filter === "approved" || filter === "rejected") return query.eq("status", filter) as T;
  return query;
}

export function deskVerifyCountCopy(filter: DeskVerifyFilter, count: number) {
  const noun = count === 1 ? "case" : "cases";
  if (filter === "all") return `${count} ${noun} in every status`;
  if (filter === "open") return `${count} open ${noun}`;
  if (filter === "closed") return `${count} closed ${noun}`;
  return `${count} ${deskVerifyFilterLabel(filter).toLowerCase()} ${noun}`;
}
