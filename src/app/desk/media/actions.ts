"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { memberHoldSentence, parseMediaRejectReason } from "@/lib/desk/media-review";
import { recordCollapsibleNotice } from "@/lib/notify/house-notice";
import { refreshDesk } from "@/lib/desk/refresh";
import { createServiceClient } from "@/lib/supabase/server";

type ReviewState = { message: string };
type ReviewResult = {
  outcome: string;
  profile_id: string | null;
  owner_id: string | null;
  media_kind: string | null;
  profile_held: boolean;
};
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const PATH = "/desk/media";

export async function reviewMediaItem(_previous: ReviewState | null, formData: FormData): Promise<ReviewState> {
  const desk = await requireDesk(PATH);
  if (!desk.allowed) return { message: "Only desk staff can review media." };
  const id = String(formData.get("id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = decision === "rejected" ? parseMediaRejectReason(formData.get("reason")) : null;
  if (!UUID.test(id) || (decision !== "approved" && decision !== "rejected" && decision !== "pending")) {
    return { message: "Choose a valid media review action." };
  }
  if (decision === "rejected" && !reason) return { message: "Choose a rejection reason." };

  // Use the staff session so the database also checks the actor's current role.
  const { data, error } = await desk.supabase.rpc("review_desk_media", {
    p_media_id: id,
    p_decision: decision,
    p_reason: reason,
  }).single();
  const result = data as ReviewResult | null;
  if (!error && result) {
    switch (result.outcome) {
      case "forbidden":
        return { message: "Only desk staff can review media." };
      case "invalid":
        return { message: "That action is not available for this media." };
      case "not_pending":
        refreshDesk([PATH]);
        return { message: "This item is no longer pending. Your decision was not applied." };
      case "not_found":
      case "profile_inactive":
        refreshDesk([PATH]);
        return { message: "This item is no longer in the media queue. Your decision was not applied." };
    }
  }
  if (error || result?.outcome !== "applied" || !result.profile_id || !result.media_kind) {
    return { message: "Could not confirm the media review. Refresh the queue before trying again." };
  }

  const { profile_id: profileId, owner_id: ownerId, media_kind: kind, profile_held: onHold } = result;
  let noticeUnconfirmed = false;
  if (decision === "rejected" && ownerId) {
    try {
      await recordCollapsibleNotice(createServiceClient() ?? desk.supabase, {
        userId: ownerId,
        kind: "media_hold",
        title: onHold ? "Your profile is on hold" : "Photograph not accepted",
        body: memberHoldSentence(reason, onHold),
        href: `/app/profiles/${profileId}?edit=1&section=album`,
        forProfileId: profileId,
        matchProfileId: profileId,
      });
    } catch {
      noticeUnconfirmed = true;
    }
  }
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "media.review",
    entityType: "media",
    entityId: id,
    metadata: { decision, reason, kind, profile: profileId },
  });
  refreshDesk([PATH, "/desk/profiles", `/app/profiles/${profileId}`, "/browse"]);
  const message = decision === "approved" ? "Media approved."
    : decision === "pending" ? "Media kept on hold."
    : onHold ? "Photo rejected and profile placed on hold." : "Media rejected.";
  return { message: noticeUnconfirmed ? `${message} The member notice could not be confirmed.` : message };
}
