import { OwnerGate, ownerGateLine } from "@/components/owner-gate";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { workingProfileId } from "@/lib/profile/working-profile";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { matchingToolsLocked } from "@/lib/profile/visibility";

export async function ProfileFinishBanner() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return null;
  const me = await ensureAppUser(supabase, user);
  if (!me) return null;
  const listed = await listOwnProfiles(supabase, me.id);
  const id = workingProfileId(me.active_profile_id, listed.map((row) => row.id));
  if (!id) return null;
  const { data } = await supabase
    .from("profiles")
    .select("status, is_complete, phone_otp_verified_at")
    .eq("id", id)
    .maybeSingle();
  if (matchingToolsLocked(data?.status)) return null;
  const line = ownerGateLine({
    mobile: !data?.phone_otp_verified_at,
    details: data?.is_complete !== true,
    held: data?.status === "on_hold",
  });
  if (!line) return null;
  return <OwnerGate line={line} href={`/app/profiles/${id}`} />;
}
