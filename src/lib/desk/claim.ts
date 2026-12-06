import { isClosedDeskStatus } from "@/lib/desk/sla";

export type DeskClaimKind = "ticket" | "safety" | "verification" | "profile";

/** Profiles stay claimable so staff can resume status work on live rows. */
export function canClaimDeskWork(kind: DeskClaimKind, status?: string | null): boolean {
  if (kind === "profile") return true;
  return !isClosedDeskStatus(status);
}

export function deskWorkOwner(
  assignedTo: string | null | undefined,
  meId: string | null | undefined,
): "mine" | "unassigned" | "other" {
  if (!assignedTo) return "unassigned";
  if (meId && assignedTo === meId) return "mine";
  return "other";
}

export function canEditDeskWork(
  assignedTo: string | null | undefined,
  meId: string | null | undefined,
): boolean {
  return deskWorkOwner(assignedTo, meId) === "mine";
}

export function deskClaimHint(
  assignedTo: string | null | undefined,
  meId: string | null | undefined,
): string | null {
  const owner = deskWorkOwner(assignedTo, meId);
  if (owner === "mine") return null;
  if (owner === "unassigned") {
    return "Take this first before changing status or adding notes.";
  }
  return "Only the assigned staff member can change status or add notes.";
}

export type DeskAssigneeGate = "ok" | "unassigned" | "held";

export function deskAssigneeGate(
  assignedTo: string | null | undefined,
  meId: string | null | undefined,
): DeskAssigneeGate {
  const owner = deskWorkOwner(assignedTo, meId);
  if (owner === "mine") return "ok";
  if (owner === "unassigned") return "unassigned";
  return "held";
}
