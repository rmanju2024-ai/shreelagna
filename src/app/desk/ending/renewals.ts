import { z } from "zod";
import { DESK_PAGE_SIZE } from "@/lib/desk/pager";

export const renewalFilter = z.enum(["both", "ending", "expired"]);
export type RenewalFilter = z.infer<typeof renewalFilter>;

export const renewalBatch = z.object({
  show: renewalFilter,
  profileIds: z.array(z.guid()).min(1).max(DESK_PAGE_SIZE),
  requestId: z.guid(),
});

export const renewalPage = z.object({
  total: z.int().nonnegative(),
  page: z.int().positive(),
  asOf: z.iso.datetime({ offset: true }),
  rows: z.array(z.object({
    profileId: z.guid(),
    endsAt: z.iso.datetime({ offset: true }),
    kind: z.enum(["paid", "welcome", "lapsed"]),
    planCode: z.string().nullable(),
    planName: z.string().nullable(),
    memberCode: z.string().nullable(),
    subjectName: z.string().nullable(),
    mobile: z.string().nullable(),
    displayName: z.string().nullable(),
    email: z.string().nullable(),
  })).max(DESK_PAGE_SIZE),
});

export const renewalOutcome = z.enum(["sent", "already_sent", "not_eligible"]);
export type RenewalOutcome = z.infer<typeof renewalOutcome> | "unconfirmed";
export type RenewalBatchResult =
  | { ok: true; outcomes: { profileId: string; outcome: RenewalOutcome }[] }
  | { ok: false; error: string };

export type RenewalLine = { profileId: string; title: string; code: string; detail: string };
