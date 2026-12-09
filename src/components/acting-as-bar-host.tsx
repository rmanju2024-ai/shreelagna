import { Suspense } from "react";
import { ActingAsBarClient } from "@/components/acting-as-bar";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";
import { displayFirstName, profileKindLabel } from "@/lib/profile/options";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { workingProfileId } from "@/lib/profile/working-profile";
import type { ActingAsProfile } from "@/lib/profile/acting-as";

function toActingAs(row: {
  id: string;
  subject_full_name: string | null;
  profile_type: string | null;
  member_code: string | null;
}): ActingAsProfile {
  return {
    id: row.id,
    name: displayFirstName(row.subject_full_name ?? "") || "Profile",
    kind: profileKindLabel(row.profile_type),
    code: row.member_code,
  };
}

/** Sticky under the brand bar — only when a parent has 2+ profiles. */
export async function ActingAsBarHost() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return null;
  const me = await ensureAppUser(supabase, user);
  if (!me || isStaffRole(me.role)) return null;
  const listed = await listOwnProfiles(supabase, me.id);
  if (listed.length < 2) return null;
  const workingId = workingProfileId(
    me.active_profile_id,
    listed.map((row) => row.id),
  );
  if (!workingId) return null;
  const activeRow = listed.find((row) => row.id === workingId);
  if (!activeRow) return null;
  const active = toActingAs(activeRow);
  const others = listed.filter((row) => row.id !== workingId).map(toActingAs);

  return (
    <Suspense fallback={null}>
      <ActingAsBarClient active={active} others={others} />
    </Suspense>
  );
}
