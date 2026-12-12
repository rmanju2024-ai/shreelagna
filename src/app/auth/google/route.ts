import { safeNextPath } from "@/lib/auth/safe-next";
import { requestSiteOrigin } from "@/lib/site-url";
import { NextResponse, type NextRequest } from "next/server";

export function googleAuthState(next: string, app = false): string {
  return `g.${Buffer.from(JSON.stringify({ next, app: app || undefined }), "utf8").toString("base64url")}`;
}

export function googleStateRequestsApp(state: string): boolean {
  try {
    const parsed = JSON.parse(Buffer.from(state.slice(2), "base64url").toString("utf8")) as { app?: boolean };
    return parsed.app === true;
  } catch {
    return false;
  }
}

export function googleRedirectUri(origin: string): string {
  if (origin.includes("marriageconnect.in")) return "https://www.marriageconnect.in/auth/callback";
  return `${origin}/auth/callback`;
}

export async function GET(request: NextRequest) {
  const origin = requestSiteOrigin(request);
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const fromApp = request.nextUrl.searchParams.get("app") === "1";
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    return NextResponse.redirect(`${origin}/login?error=config`);
  }
  const redirectUri = googleRedirectUri(origin);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: googleAuthState(next, fromApp),
    prompt: "select_account",
    access_type: "online",
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
