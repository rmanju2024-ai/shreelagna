import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

/**
 * Shared member session for server actions/pages.
 * Uses JWT claims (getAuth) — never getUser()+setSession cookie replay,
 * which can false-redirect to /login after middleware refreshes cookies.
 */
export async function loadMemberGate() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return { ok: false as const, reason: "auth" as const };
  const me = await ensureAppUser(supabase, user);
  if (!me) return { ok: false as const, reason: "account" as const };
  const accessToken = (await supabase.auth.getSession()).data.session?.access_token;
  const admin = createServiceClient();
  return {
    ok: true as const,
    supabase: admin ?? supabase,
    user,
    me,
    accessToken,
    usingService: Boolean(admin),
  };
}

export function redirectMemberGateFailure(
  reason: "auth" | "account",
  next = "/app",
): never {
  if (reason === "account") redirect("/login?error=account");
  redirect(`/login?next=${encodeURIComponent(next)}`);
}

/** Hard gate for form/page flows that already navigate via redirect. */
export async function requireMemberGate(next = "/app") {
  const gate = await loadMemberGate();
  if (!gate.ok) redirectMemberGateFailure(gate.reason, next);
  return gate;
}
