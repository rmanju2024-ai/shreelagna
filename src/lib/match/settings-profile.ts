import type { SupabaseClient } from "@supabase/supabase-js";
import { missingPayloadColumn } from "@/lib/profile/db-errors";
import { PROFILE_SETTINGS_COLUMNS } from "./profile-settings";

type SettingsRow = { id: string; status: string } & Record<string, unknown>;

/** Some installations predate one or more settings migrations. Keep every column that actually exists. */
export async function loadSettingsProfile(supabase: SupabaseClient, ownerId: string, profileId: string) {
  const optional = Object.fromEntries(PROFILE_SETTINGS_COLUMNS.map((column) => [column, true]));
  for (;;) {
    const { data, error } = await supabase
      .from("profiles")
      .select(["id", "status", ...Object.keys(optional)].join(", "))
      .eq("id", profileId)
      .eq("created_by", ownerId)
      .maybeSingle();
    if (!error) return { profile: data as SettingsRow | null, error: null };
    const missing = (error.code === "42703" || error.code === "PGRST204")
      ? missingPayloadColumn(error, optional)
      : null;
    if (!missing) return { profile: null, error };
    delete optional[missing];
  }
}
