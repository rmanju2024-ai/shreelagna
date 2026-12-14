"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { revalidateInboxBadges } from "@/lib/notices/revalidate-inbox-badges";
import { recordStaffReviewNotice, syncProfileViewNotices } from "@/lib/notify/house-notice";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { createServiceClient } from "@/lib/supabase/server";

const seenInput = z.object({
  profileId: z.guid(),
  firstView: z.boolean(),
  rows: z.array(z.object({ id: z.guid(), createdAt: z.iso.datetime({ offset: true }) })).max(1000),
});

export async function acknowledgeAlerts(input: z.input<typeof seenInput>): Promise<boolean> {
  const parsed = seenInput.safeParse(input);
  if (!parsed.success) return false;
  const { profileId, firstView, rows } = parsed.data;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return false;
  const me = await ensureAppUser(supabase, user);
  if (!me || isStaffRole(me.role)) return false;

  // Use the member's connection (and RLS). Match the version actually loaded:
  // a repeat profile visit can reset read_at and advance created_at on the same ID.
  const readAt = new Date().toISOString();
  for (let i = 0; i < rows.length; i += 40) {
    const versions = rows.slice(i, i + 40).map(({ id, createdAt }) => `and(id.eq.${id},created_at.eq.${createdAt})`);
    const { error } = await supabase.from("notices")
      .update({ read_at: readAt }).eq("user_id", me.id).eq("for_profile_id", profileId).neq("kind", "chat").is("read_at", null)
      .or(versions.join(","));
    if (error) {
      if (i > 0) {
        revalidateInboxBadges();
        refresh();
      }
      return false;
    }
  }

  let backfilled = false;
  if (firstView) {
    const owned = await listOwnProfiles(supabase, me.id);
    if (owned.some((profile) => profile.id === profileId)) {
      const db = createServiceClient() ?? supabase;
      backfilled = await syncProfileViewNotices(db, me.id, profileId);
      const since = new Date();
      since.setMonth(since.getMonth() - 6);
      after(async () => {
        await db.from("notices").delete().eq("user_id", me.id).neq("kind", "chat").lt("created_at", since.toISOString());
        const { data: reviewNotes } = await db.from("profiles").select("id, trust_review_note").in("id", owned.map(({ id }) => id));
        for (const row of reviewNotes ?? []) {
          const comment = String(row.trust_review_note ?? "").trim();
          if (comment) await recordStaffReviewNotice(db, { userId: me.id, profileId: String(row.id), body: comment });
        }
      });
    }
  }
  if (rows.length || backfilled) {
    // Clear header / Inbox badges as soon as the read sticks.
    revalidateInboxBadges();
    refresh();
  }
  return true;
}
