import type { Membership } from "@/lib/membership/access";
import { WELCOME_PLAN_NAME } from "@/lib/membership/catalog";
import { formatIstDate } from "@/lib/time/ist";

export type PlanMark = {
  id: string;
  text: string;
  hint: string;
  tone: "live" | "wait" | "soft";
};

export function planHeaderMarks(input: {
  access: Pick<Membership, "kind" | "live" | "lapsed" | "label" | "daysLeft" | "until">;
  pendingName?: string | null;
  used: number | null;
  limit: number | null;
}): PlanMark[] {
  const { access } = input;
  const name =
    access.kind === "welcome"
      ? WELCOME_PLAN_NAME
      : access.kind === "none"
        ? access.lapsed
          ? "Ended"
          : "No plan"
        : access.kind === "house"
          ? /admin/i.test(access.label)
            ? "Admin"
            : "Staff"
          : access.label.replace(/\s+plan$/i, "");
  const marks: PlanMark[] = [{ id: "plan", text: name, hint: "Plan", tone: access.live ? "live" : "wait" }];
  if (input.pendingName) marks.push({ id: "wait", text: input.pendingName, hint: "Waiting", tone: "wait" });
  if (access.live && access.kind !== "house") {
    marks.push({
      id: "days",
      text: `${access.daysLeft}`,
      hint: "Days left",
      tone: "soft",
    });
  }
  if (access.until && (access.lapsed || (access.live && access.kind !== "house"))) {
    marks.push({
      id: "end",
      text: formatIstDate(access.until, false),
      hint: access.lapsed ? "Expired on" : "Expiry date",
      tone: "soft",
    });
  }
  if (access.live && input.used !== null) {
    marks.push({
      id: "use",
      text: input.limit == null ? `${input.used}` : `${input.used} of ${input.limit}`,
      hint: "Profiles used",
      tone: "soft",
    });
  }
  return marks;
}
