"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import { refreshDesk } from "@/lib/desk/refresh";
import { isAddonPlan, isPlanCode, readPlanForm } from "@/lib/membership/catalog";
import { notifyMembershipOutcome } from "@/lib/membership/notify-member";
import { createServiceClient } from "@/lib/supabase/server";

const deskPath = "/desk/covers";
const catalogPath = "/desk/plans";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type PlanActionState = { ok: true; message: string } | { ok: false; error: string };
export type GrantState = PlanActionState & { requestId: string };
export type PlanWriteState = { ok: true; name: string; code: string } | { ok: false; error: string };

type Operation = "confirm" | "decline" | "extend" | "refund" | "invoice_note" | "grant";
type MembershipWrite = {
  outcome: string;
  membership_id: string | null;
  user_id: string | null;
  profile_id: string | null;
  plan_code: string | null;
  plan_name: string | null;
  notice_ends_at: string | null;
};

function refreshMembership() {
  refreshDesk([deskPath, catalogPath, "/app/plans", "/"]);
}

function refreshCatalog() {
  refreshDesk([catalogPath, deskPath, "/app/plans", "/"]);
}

async function writeMembership(
  operation: Operation,
  id: string,
  fields: {
    p_expected_plan_code?: string;
    p_expected_profile_id?: string | null;
    p_member_code?: string;
    p_note?: string;
    p_months?: number;
  } = {},
): Promise<PlanActionState> {
  const desk = await requireDesk(deskPath);
  if (!desk.allowed) return { ok: false, error: "Only Desk staff can change memberships." };
  if (operation === "grant" && !desk.admin) {
    return { ok: false, error: "Only an admin can grant a plan." };
  }

  const { data, error } = await desk.supabase
    .rpc("write_desk_membership", { p_operation: operation, p_membership_id: id, ...fields })
    .single<MembershipWrite>();
  if (error || !data) {
    return {
      ok: false,
      error: operation === "grant"
        ? "Could not verify the grant. Retrying from this form will not add the same grant twice."
        : "Could not verify the membership change. Check the latest list before trying again.",
    };
  }
  switch (data.outcome) {
    case "already_granted":
      revalidatePath(deskPath);
      return { ok: true, message: "This grant was already applied. Nothing was added again." };
    case "request_changed":
      revalidatePath(deskPath);
      return { ok: false, error: "The member changed this request. Review the updated plan and profile before deciding." };
    case "not_pending":
    case "not_active":
      revalidatePath(deskPath);
      return {
        ok: false,
        error: data.outcome === "not_pending" ? "This request is no longer waiting." : "This membership is no longer active.",
      };
    case "not_found":
      if (operation !== "grant") revalidatePath(deskPath);
      return { ok: false, error: operation === "grant" ? "No profile found for that ID." : "The membership was not found." };
    case "admin_account":
      return { ok: false, error: "Plans cannot be granted to an admin account." };
    case "plan_not_found":
      return { ok: false, error: "That plan is not in the catalog." };
    case "forbidden":
      return { ok: false, error: "Only Desk staff can change memberships." };
  }
  if (data.outcome !== "applied" || !data.membership_id || !data.user_id || !data.plan_code) {
    return { ok: false, error: "The membership change was not applied. Review the details before trying again." };
  }

  const addon = isAddonPlan(data.plan_code);
  const metadata =
    operation === "grant" ? { plan: data.plan_code, profile: data.profile_id, member: fields.p_member_code, user: data.user_id }
      : operation === "confirm" ? { plan: data.plan_code, user: data.user_id, addon }
        : operation === "invoice_note" ? { note: fields.p_note }
          : operation === "extend" ? { months: fields.p_months, user: data.user_id }
            : { user: data.user_id, plan: data.plan_code };
  let endsAt = data.notice_ends_at;
  if (operation === "extend" && !endsAt) {
    const db = createServiceClient() ?? desk.supabase;
    const { data: live } = await db
      .from("memberships")
      .select("ends_at")
      .eq("id", data.membership_id)
      .maybeSingle();
    endsAt = typeof live?.ends_at === "string" ? live.ends_at : null;
  }
  await Promise.all([
    writeAudit({
      actorUserId: desk.me.id,
      actorRole: desk.me.role,
      action: `membership.${operation}`,
      entityType: "membership",
      entityId: data.membership_id,
      metadata,
    }),
    // Delivery is best effort. Never retry an already-applied membership to send an alert.
    operation !== "invoice_note"
      ? notifyMembershipOutcome({
          userId: data.user_id,
          profileId: data.profile_id,
          operation,
          planCode: data.plan_code,
          planName: data.plan_name || data.plan_code,
          endsAt,
          months: fields.p_months,
        }).catch(() => undefined)
      : Promise.resolve(),
  ]);
  refreshMembership();
  const message = {
    confirm: addon ? "Five More added to the account." : "Plan approved and active.",
    decline: "Request rejected.",
    grant: addon ? "Five More granted to the account." : "Plan granted and active.",
    extend: "Membership extended.",
    refund: "Membership cancelled and refund noted. No payment was sent.",
    invoice_note: "Invoice note saved.",
  }[operation];
  return { ok: true, message };
}

export async function updatePlanMembership(_prev: PlanActionState | null, formData: FormData): Promise<PlanActionState> {
  const id = String(formData.get("id") ?? "");
  if (!uuid.test(id)) return { ok: false, error: "Missing or invalid membership ID." };

  const operation = formData.get("operation");
  switch (operation) {
    case "confirm":
    case "decline": {
      const code = String(formData.get("plan") ?? "");
      const profile = formData.get("profile");
      if (!code || typeof profile !== "string" || (profile && !uuid.test(profile))) {
        return { ok: false, error: "Reload the request before deciding." };
      }
      return writeMembership(operation, id, { p_expected_plan_code: code, p_expected_profile_id: profile || null });
    }
    case "extend": {
      const months = Number(formData.get("months"));
      if (!Number.isInteger(months) || months < 1 || months > 24) {
        return { ok: false, error: "Enter a whole number from 1 to 24 months." };
      }
      return writeMembership(operation, id, { p_months: months });
    }
    case "refund":
    case "invoice_note": {
      const note = String(formData.get("note") ?? "").trim().slice(0, 500);
      if (operation === "invoice_note" && !note) return { ok: false, error: "Enter an invoice note first." };
      return writeMembership(operation, id, { p_note: note });
    }
    default:
      return { ok: false, error: "Choose a membership action." };
  }
}

export async function grantPlan(_prev: GrantState | null, formData: FormData): Promise<GrantState> {
  const requestId = String(formData.get("request_id") ?? "");
  if (!uuid.test(requestId)) return { ok: false, error: "The grant form expired. Try again.", requestId: randomUUID() };
  const typed = String(formData.get("member") ?? "").trim().toUpperCase();
  const shaped = typed.replace(/[^A-Z0-9]/g, "").match(/^MC([A-Z]{2})([FMX])(\d+)$/);
  const memberCode = shaped ? `MC-${shaped[1]}-${shaped[2]}-${shaped[3]}` : typed;
  const code = String(formData.get("plan") ?? "");
  if (!memberCode || !isPlanCode(code)) return { ok: false, error: "Enter a profile ID and choose a plan.", requestId };
  const result = await writeMembership("grant", requestId, {
    p_member_code: memberCode,
    p_expected_plan_code: code,
  });
  return { ...result, requestId: result.ok ? randomUUID() : requestId };
}

async function writeCatalog(operation: "add" | "save", formData: FormData): Promise<PlanWriteState> {
  const desk = await requireDesk(catalogPath);
  if (!desk.allowed || !desk.admin) return { ok: false, error: "Only admins can change the catalog." };
  const plan = readPlanForm(formData);
  if (!plan) return { ok: false, error: "Check the plan fields and try again." };

  const { data, error } = await desk.supabase.rpc("write_desk_plan_catalog", {
    p_operation: operation,
    p_plan: {
      code: plan.code,
      name: plan.name,
      tagline: plan.tagline,
      months: plan.months,
      price_inr: plan.priceInr,
      featured: plan.featured,
      for_sale: plan.forSale,
      sort_order: plan.sortOrder,
      interest_limit: plan.interestLimit,
      perks: plan.perks,
    },
  });
  if (error) return { ok: false, error: "Could not verify the catalog change. Check the catalog before trying again." };
  if (data === "duplicate") return { ok: false, error: "That code is already in the catalog." };
  if (data === "not_found") return { ok: false, error: "That plan is no longer in the catalog." };
  if (data === "forbidden") return { ok: false, error: "Only admins can change the catalog." };
  if (data !== "applied") return { ok: false, error: "The catalog change was not applied." };

  await writeAudit({
    actorUserId: desk.me.id,
    actorRole: desk.me.role,
    action: `plan.${operation}`,
    entityType: "plan",
    entityId: plan.code,
    metadata: operation === "add" ? { name: plan.name } : { name: plan.name, months: plan.months, price: plan.priceInr },
  });
  refreshCatalog();
  return { ok: true, name: plan.name, code: plan.code };
}

export async function savePlan(_prev: PlanWriteState | null, formData: FormData): Promise<PlanWriteState> {
  return writeCatalog("save", formData);
}

export async function addPlan(_prev: PlanWriteState | null, formData: FormData): Promise<PlanWriteState> {
  return writeCatalog("add", formData);
}
