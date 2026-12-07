/** Desk profile status labels + helpers for audit / change-log. */

export const DESK_PROFILE_STATUS_OPS = [
  "pending_review",
  "draft",
  "on_hold",
  "active",
  "hidden",
  "married",
  "banned",
] as const;

export type DeskProfileStatusOp = (typeof DESK_PROFILE_STATUS_OPS)[number];

export function deskProfileStatusLabel(status: string): string {
  if (status === "pending_review") return "In review";
  if (status === "on_hold") return "On hold";
  if (status === "active") return "Live";
  if (status === "hidden") return "Hidden";
  if (status === "married") return "Marriage fixed";
  if (status === "banned") return "Closed";
  if (status === "draft") return "Draft";
  return status.replace(/_/g, " ");
}

export function isDeskProfileStatusOp(value: string): value is DeskProfileStatusOp {
  return (DESK_PROFILE_STATUS_OPS as readonly string[]).includes(value);
}

/** Marriage columns staff Desk should stamp when marking Marriage fixed. */
export function deskMarriageFixedPatch(note?: string | null) {
  return {
    marriage_source: "desk",
    marriage_fixed_at: new Date().toISOString(),
    marriage_note: note?.trim() ? note.trim().slice(0, 500) : null,
  };
}

/** Denied Desk status writes that should still leave an audit trail. */
export function deskStatusDeniedReason(args: {
  assignedTo: string | null | undefined;
  meId: string | null | undefined;
  versionMatch: boolean;
}): "unassigned" | "held" | "stale" | null {
  if (!args.versionMatch) return "stale";
  if (!args.assignedTo) return "unassigned";
  if (args.meId && args.assignedTo !== args.meId) return "held";
  return null;
}
