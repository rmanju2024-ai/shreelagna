const DEFAULT_LIVE = "https://www.marriageconnect.in";
/** Auth API host — never the public website. */
const DEFAULT_SUPABASE = "https://polctldhftsztcjwsvel.supabase.co";

function isSupabaseApiHost(host: string): boolean {
  const name = host.toLowerCase();
  return name.endsWith(".supabase.co") || name.endsWith(".supabase.in");
}

export function publicSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || DEFAULT_LIVE;
  return raw.replace(/\/$/, "");
}

export function liveSiteHost(host: string | null | undefined): boolean {
  const name = String(host ?? "").split(":")[0].toLowerCase();
  return name === "marriageconnect.in" || name === "www.marriageconnect.in";
}

export function isRenderHost(host: string | null | undefined): boolean {
  const name = String(host ?? "").split(":")[0].toLowerCase();
  return name.endsWith(".onrender.com");
}

export function requestSiteOrigin(request: { nextUrl: { protocol: string; host: string } }): string {
  const host = request.nextUrl.host.split(":")[0].toLowerCase();
  if (
    liveSiteHost(host) ||
    isVercelPreviewHost(host) ||
    isRenderHost(host) ||
    host === "localhost" ||
    host.startsWith("127.")
  ) {
    return `${request.nextUrl.protocol}//${host}`;
  }
  return publicSiteOrigin();
}

export function supabaseApiOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "") || "";
  try {
    if (raw && isSupabaseApiHost(new URL(raw).hostname)) return raw;
  } catch {
    /* use default */
  }
  return DEFAULT_SUPABASE;
}

export function supabaseAuthUrl(pathAndQuery: string): string {
  const path = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  return `${supabaseApiOrigin()}${path}`;
}

export function fixOAuthStartUrl(raw: string): string {
  const base = supabaseApiOrigin();
  try {
    const url = new URL(raw, base);
    if (isSupabaseApiHost(url.hostname)) return url.toString();
    return `${base}${url.pathname}${url.search}`;
  } catch {
    return `${base}/auth/v1/authorize`;
  }
}

export function isVercelPreviewHost(host: string | null | undefined): boolean {
  const name = String(host ?? "").split(":")[0].toLowerCase();
  return name.endsWith(".vercel.app");
}

/** Stay on the host the visitor opened. Only fold the bare domain onto www. */
export function canonicalSiteUrl(pathAndQuery: string, host?: string | null): string | null {
  const name = String(host ?? "").split(":")[0].toLowerCase();
  if (name !== "marriageconnect.in") return null;
  const path = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  return `https://www.marriageconnect.in${path}`;
}
