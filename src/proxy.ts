import { type NextRequest, NextResponse } from "next/server";
import { supabaseAuthUrl } from "@/lib/site-url";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/auth/v1")) {
    return NextResponse.redirect(supabaseAuthUrl(`${path}${request.nextUrl.search}`));
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!api/version|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
