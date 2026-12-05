"use server";

import { ensureAppUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/desk/audit";
import { isPlanCode } from "@/lib/membership/catalog";
import { fetchPlanByCode, loadMembership } from "@/lib/membership/load";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function refresh() {
  revalidatePath("/app/plans");
  revalidatePath("/browse");
  revalidatePath("/", "layout");
}

export async function requestPlan(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/app/plans");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  if (me.role === "admin" || me.role === "service") redirect("/app/plans");

  const code = String(formData.get("plan") ?? "");
  const db = createServiceClient() ?? supabase;
  const plan = isPlanCode(code) ? await fetchPlanByCode(db, code) : null;
  if (!plan?.forSale) redirect("/app/plans?error=unavailable");

  const working = await requireWorkingProfile(supabase, me);
  if (formData.get("profile") !== working.id) redirect("/app/plans?error=profile");

  const profile = working.listed.find((row) => row.id === working.id);
  const access = await loadMembership(db, me, profile ?? { id: working.id });
  if ((plan.addon && !access.live) || (access.live && access.planCode === plan.code)) {
    redirect("/app/plans?error=unavailable");
  }

  const { data: pending, error: pendingError } = await supabase
    .from("memberships")
    .select("id, plan_code")
    .eq("user_id", me.id)
    .eq("profile_id", working.id)
    .eq("status", "pending")
    .eq("source", "request")
    .maybeSingle();

  if (pendingError) redirect("/app/plans?error=request");
  if (pending?.plan_code === code) redirect("/app/plans");

  let requestId: string;
  if (pending?.id) {
    const { data, error } = await supabase
      .from("memberships")
      .update({ plan_code: code })
      .eq("id", pending.id)
      .eq("user_id", me.id)
      .eq("profile_id", working.id)
      .eq("status", "pending")
      .eq("source", "request")
      .select("id")
      .maybeSingle();
    if (error || !data?.id) redirect("/app/plans?error=request");
    requestId = data.id;
  } else {
    const { data, error } = await supabase
      .from("memberships")
      .insert({
        user_id: me.id,
        profile_id: working.id,
        plan_code: code,
        source: "request",
        status: "pending",
      })
      .select("id")
      .maybeSingle();
    if (error || !data?.id) redirect("/app/plans?error=request");
    requestId = data.id;
  }

  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "membership.request",
    entityType: "membership",
    entityId: requestId,
    metadata: { plan: code, profile: working.id },
  });
  refresh();
  redirect("/app/plans");
}
