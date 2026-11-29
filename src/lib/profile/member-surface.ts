import { redirect } from "next/navigation";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/desk/access";

/** Discover and Inbox belong to a member profile. Desk logins use staff review instead. */
export async function redirectHouseFromMemberSurface() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return;
  const me = await ensureAppUser(supabase, user);
  if (me && isStaffRole(me.role)) redirect("/");
}
