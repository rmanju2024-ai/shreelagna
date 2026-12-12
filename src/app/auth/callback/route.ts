import { googleRedirectUri, googleStateRequestsApp } from "@/app/auth/google/route";
import { safeNextPath } from "@/lib/auth/safe-next";
import { requestSiteOrigin, supabaseApiOrigin } from "@/lib/site-url";
import { trustSystemCa } from "@/lib/node/trust-system-ca";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function googleStateNext(state: string): string | null {
  try {
    const parsed = JSON.parse(Buffer.from(state.slice(2), "base64url").toString("utf8")) as { next?: string };
    return typeof parsed.next === "string" ? safeNextPath(parsed.next) : null;
  } catch {
    return null;
  }
}

async function exchangeGoogleCode(code: string, redirectUri: string): Promise<string | null> {
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!secret || !clientId) return null;
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: secret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) return null;
  const json = (await response.json()) as { id_token?: string };
  return json.id_token ?? null;
}

async function exchangeIdToken(
  url: string,
  key: string,
  request: NextRequest,
  idToken: string,
  dest: string,
) {
  const redirect = NextResponse.redirect(new URL(dest, requestSiteOrigin(request)));
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          redirect.cookies.set(name, value, {
            ...options,
            path: "/",
            sameSite: "lax",
            secure: request.nextUrl.protocol === "https:",
          });
        });
      },
    },
  });
  const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: idToken });
  return { redirect, error };
}

function isNetworkError(message: string | undefined) {
  const m = (message ?? "").toLowerCase();
  return m.includes("fetch") || m.includes("certificate") || m.includes("ssl");
}

async function exchange(
  url: string,
  key: string,
  request: NextRequest,
  code: string,
  dest: string,
) {
  const redirect = NextResponse.redirect(new URL(dest, requestSiteOrigin(request)));
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          redirect.cookies.set(name, value, {
            ...options,
            path: "/",
            sameSite: "lax",
            secure: request.nextUrl.protocol === "https:",
          });
        });
      },
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return { redirect, error };
}

export async function GET(request: NextRequest) {
  trustSystemCa();

  const { searchParams } = new URL(request.url);
  const origin = requestSiteOrigin(request);
  const code = searchParams.get("code");
  const state = searchParams.get("state") ?? "";
  const oauthError = searchParams.get("error");
  const oauthDesc = searchParams.get("error_description");
  const dest = safeNextPath(searchParams.get("next"));

  console.info("[auth/callback] hit", {
    origin,
    dest,
    hasCode: Boolean(code),
    oauthError,
    oauthDesc,
  });

  if (oauthError) {
    return NextResponse.redirect(`${origin}/login?error=google`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const inAppWebView = /;\s*wv\)/i.test(request.headers.get("user-agent") ?? "");
  const openedByApp = searchParams.get("inapp") === "1";
  if (googleStateRequestsApp(state) && !inAppWebView && !openedByApp && !searchParams.has("web")) {
    const resume = new URL("https://www.marriageconnect.in/auth/callback");
    resume.searchParams.set("code", code);
    resume.searchParams.set("state", state);
    resume.searchParams.set("inapp", "1");
    const intent = `intent://www.marriageconnect.in${resume.pathname}${resume.search}#Intent;scheme=https;package=in.marriageconnect.app;end`;
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Marriage Connect</title><p style="font-family:sans-serif">Returning to Marriage Connect…</p><script>location.replace(${JSON.stringify(intent)})</script><p><a href="${resume.pathname}${resume.search}&web=1">Continue in the browser</a></p>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }

  const url = supabaseApiOrigin();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.redirect(`${origin}/login?error=config`);
  }

  if (state.startsWith("g.")) {
    const googleDest = googleStateNext(state) ?? dest;
    const session = await exchangeGoogleCode(code, googleRedirectUri(origin));
    if (!session) return NextResponse.redirect(`${origin}/login?error=google`);
    const signed = await exchangeIdToken(url, key, request, session, googleDest);
    if (signed.error) return NextResponse.redirect(`${origin}/login?error=google`);
    return signed.redirect;
  }

  try {
    let last = await exchange(url, key, request, code, dest);
    if (isNetworkError(last.error?.message)) {
      last = await exchange(url, key, request, code, dest);
    }
    if (last.error) {
      console.error("[auth/callback] exchange failed", last.error.message);
      const safe = isNetworkError(last.error.message)
        ? "network"
        : encodeURIComponent(last.error.message.slice(0, 80));
      return NextResponse.redirect(`${origin}/login?error=${safe}`);
    }
    console.info("[auth/callback] success", dest);
    return last.redirect;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    console.error("[auth/callback] exception", message);
    const safe = isNetworkError(message) ? "network" : "auth";
    return NextResponse.redirect(`${origin}/login?error=${safe}`);
  }
}
