import { safeNextPath } from "@/lib/auth/safe-next";
import { requestSiteOrigin } from "@/lib/site-url";
import { NextResponse, type NextRequest } from "next/server";

const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID?.trim() ||
  "529323384894-77f22p3otuk3aglr3hu53jdum22pnd5n.apps.googleusercontent.com";

export function googleAuthState(next: string): string {
  return `g.${Buffer.from(JSON.stringify({ next }), "utf8").toString("base64url")}`;
}

export function googleRedirectUri(origin: string): string {
  if (origin.includes("marriageconnect.in")) return "https://www.marriageconnect.in/auth/callback";
  return `${origin}/auth/callback`;
}

export async function GET(request: NextRequest) {
  const origin = requestSiteOrigin(request);
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  if (!process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    return NextResponse.redirect(`${origin}/login?error=config`);
  }
  const redirectUri = googleRedirectUri(origin);
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: googleAuthState(next),
    prompt: "select_account",
    access_type: "online",
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
