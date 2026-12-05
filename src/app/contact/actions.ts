"use server";

import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { refreshDesk } from "@/lib/desk/refresh";
import { parseContactForm, type ContactErrors } from "@/lib/validation/contact";

type ContactResult = { ok: true; tracked: boolean } | { ok: false; error: string; fields?: ContactErrors };

export async function submitContact(
  _prev: ContactResult | null,
  formData: FormData,
): Promise<ContactResult> {
  const parsed = parseContactForm({
    name: formData.get("name"),
    email: formData.get("email") ?? "",
    mobile: formData.get("mobile") ?? "",
    city: formData.get("city") ?? "",
    enquiry_type: formData.get("enquiry_type") || undefined,
    message: formData.get("message"),
    company: formData.get("company") ?? "",
  });

  if (!parsed.ok) {
    return parsed;
  }

  if (parsed.spam) {
    return { ok: true, tracked: false };
  }

  try {
    const { user, supabase } = await getAuth();
    if (!supabase) return { ok: false, error: "Support is temporarily unavailable. Please try again shortly." };
    if (user && !await ensureAppUser(supabase, user)) {
      return { ok: false, error: "We couldn’t confirm your account. Sign in again before sending." };
    }
    if (!user && !parsed.data.email && !parsed.data.mobile) {
      return {
        ok: false,
        error: "Add an email address or mobile number so staff can reply, or sign in to follow your request.",
        fields: { email: "Enter an email address if you don’t provide a mobile number.", mobile: "Enter a mobile number if you don’t provide an email address." },
      };
    }
    const row = {
      name: parsed.data.name,
      email: parsed.data.email || user?.email || null,
      mobile: parsed.data.mobile || null,
      city: parsed.data.city || null,
      enquiry_type: parsed.data.enquiry_type || "general",
      message: parsed.data.message,
      honeypot: null,
      created_by: user?.id ?? null,
    };
    const { error } = await supabase.from("tickets").insert(row);
    if (error) {
      return { ok: false, error: "Could not save just now. Try again later." };
    }
    refreshDesk(["/desk/tickets", "/desk/analytics", "/about", "/app/account"]);
    return { ok: true, tracked: Boolean(user) };
  } catch {
    return { ok: false, error: "Could not send just now. Please try again shortly." };
  }
}
