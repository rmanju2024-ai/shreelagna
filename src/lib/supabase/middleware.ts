import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/safe-next";

export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-mc-path", request.nextUrl.pathname);
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  if (!url || !key) {
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const path = request.nextUrl.pathname;
  if (path.startsWith("/auth/callback") || path.startsWith("/auth/google")) {
    return response;
  }

  const staffPath = path.startsWith("/desk") || path.startsWith("/admin");
  const memberPath = path.startsWith("/app");
  const hasSessionCookie = request.cookies
    .getAll()
    .some((c) => c.name.includes("-auth-token"));

  if (!hasSessionCookie) {
    if (staffPath || memberPath) {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/login";
      redirect.searchParams.set("next", path);
      return NextResponse.redirect(redirect);
    }
    return response;
  }
  // Link prefetches on public pages skip the extra auth round trip.
  const isPrefetch =
    request.headers.get("next-router-prefetch") != null || request.headers.get("purpose") === "prefetch";
  if (!staffPath && !memberPath && path !== "/login" && isPrefetch) {
    return response;
  }

  let user: { id: string } | null = null;
  try {
    // Local JWT verification; refreshes the session only when the token expired.
    const { data } = await supabase.auth.getClaims();
    user = data?.claims?.sub ? { id: data.claims.sub } : null;
  } catch {
    return response;
  }

  if ((staffPath || memberPath) && !user) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/login";
    redirect.searchParams.set("next", path);
    return NextResponse.redirect(redirect);
  }

  if (user && path === "/login" && !request.nextUrl.searchParams.get("error")) {
    const dest = safeNextPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(dest, request.url));
  }

  return response;
}
