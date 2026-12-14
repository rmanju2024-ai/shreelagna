import { homeAfterDeleteHref } from "@/lib/profile/delete-confirmation";
import { performOwnProfileDelete } from "@/lib/profile/delete-own-profile";
import { publicSiteOrigin } from "@/lib/site-url";
import { NextResponse, type NextRequest } from "next/server";

function safeReturnPath(value: unknown, profileId: string) {
  const raw = String(value ?? "").trim().split("#")[0];
  if (raw.startsWith("/app/settings/closing") && !raw.startsWith("//")) return "/app/settings/closing";
  if (raw.startsWith("/app/profiles/") && !raw.startsWith("//")) return raw;
  return `/app/settings/closing?profile=${encodeURIComponent(profileId)}`;
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const profileId = String(formData.get("profile_id") ?? "");
  const result = await performOwnProfileDelete(formData);
  // Always send the phone app and the website to the public site, never Render's localhost.
  const homeOrigin = publicSiteOrigin();
  if (!result.ok) {
    const back = new URL(safeReturnPath(formData.get("from"), profileId), homeOrigin);
    back.searchParams.set("error", result.error);
    return NextResponse.redirect(back, 303);
  }
  return NextResponse.redirect(new URL(homeAfterDeleteHref(result.switchedTo), homeOrigin), 303);
}
