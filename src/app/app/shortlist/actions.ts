"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function removeShortlistedProfile(ownerId: string, targetId: string) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/shortlist");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const { id } = await requireWorkingProfile(supabase, me);
  if (id !== ownerId || !targetId) redirect("/app/shortlist?safety=shortlist_error");

  const { error } = await supabase.from("profile_shortlists").delete()
    .eq("owner_profile_id", id).eq("shortlisted_profile_id", targetId);
  if (error) redirect("/app/shortlist?safety=shortlist_error");
  revalidatePath("/app/shortlist");
  revalidatePath(`/browse/${targetId}`);
  redirect("/app/shortlist?safety=unshortlisted");
}
