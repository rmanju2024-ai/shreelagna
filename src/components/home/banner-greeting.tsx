import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { houseRoleMark } from "@/lib/desk/access";
import { isNextNavigationError } from "@/lib/next/navigation-error";
import { BannerGreetingTagline } from "./banner-greeting-card";

type Greeting = { name: string; mark: "member" | "staff" | "admin"; holdName: boolean };

async function loadGreeting(asMember: boolean, holdName: boolean): Promise<Greeting | null> {
  try {
    const { user, supabase } = await getAuth();
    if (!user || !supabase) return null;

    const me = await ensureAppUser(supabase, user);
    if (!me) return null;

    const mark = asMember ? "member" : houseRoleMark(me.role) ?? "member";
    if (holdName || (!asMember && (me.role === "admin" || me.role === "service"))) {
      const label = mark === "admin" ? "Admin" : mark === "staff" ? "Staff" : "there";
      return { name: label, mark, holdName: true };
    }

    const { data: profile } = me.active_profile_id
      ? await supabase
          .from("profiles")
          .select("subject_full_name")
          .eq("id", me.active_profile_id)
          .maybeSingle()
      : await supabase
          .from("profiles")
          .select("subject_full_name")
          .eq("created_by", me.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

    const fullName =
      typeof profile?.subject_full_name === "string"
        ? profile.subject_full_name.trim()
        : "";
    if (!fullName) return null;

    const firstName = fullName.split(/\s+/)[0];

    return { name: firstName, mark, holdName };
  } catch (error) {
    if (isNextNavigationError(error)) throw error;
    return null;
  }
}

export async function BannerGreeting({ asMember = false, holdName = false }: { asMember?: boolean; holdName?: boolean } = {}) {
  const greeting = await loadGreeting(asMember, holdName);
  return greeting ? <BannerGreetingTagline name={greeting.name} mark={greeting.mark} holdName={greeting.holdName} /> : null;
}
