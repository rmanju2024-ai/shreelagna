import { errorHaystack } from "@/lib/profile/db-errors";

type SafetyDbError = Parameters<typeof errorHaystack>[0];

export function isSafetyReportId(value: string) {
  return /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
}

export function isMissingSafetyColumn(error: SafetyDbError, column: string) {
  const message = errorHaystack(error);
  return Boolean(error && message.includes(column) && (
    error.code === "42703" || error.code === "PGRST204" ||
    message.includes("does not exist") || message.includes("could not find")
  ));
}

export function isMissingSafetyNotes(error: SafetyDbError) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

export type SafetyChat = { frozen: boolean; lines: { at: string; who: string; body: string }[] };
export type SafetyChatResult = { kind: "ready"; chat: SafetyChat | null } | { kind: "error"; frozen: boolean | null };

export type SafetySaveStep = "note" | "hide" | "block" | "freeze";
export type SafetySaveResult =
  | { kind: "saved" | "stale" | "error" | "unassigned" | "held" }
  | { kind: "partial"; failed: SafetySaveStep[] };

export function pairIsBlocked(
  blocks: { blocker: string; blocked: string }[],
  left: string,
  right: string,
): boolean {
  if (!left || !right) return false;
  const has = (from: string, to: string) => blocks.some((row) => row.blocker === from && row.blocked === to);
  return has(left, right) && has(right, left);
}

export function orderedProfilePair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function parseSafetyEnforce(form: {
  hide?: unknown;
  block?: unknown;
  freeze?: unknown;
}): { hide: boolean; block: boolean; freeze: boolean } {
  const on = (value: unknown) => String(value ?? "") === "on" || String(value ?? "") === "true" || String(value ?? "") === "1";
  return { hide: on(form.hide), block: on(form.block), freeze: on(form.freeze) };
}
