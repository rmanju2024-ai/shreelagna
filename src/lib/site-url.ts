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

type OriginRequest = {
  nextUrl: { protocol: string; host: string };
  headers?: { get(name: string): string | null };
};

function firstHeader(headers: OriginRequest["headers"], name: string): string {
  return headers?.get?.(name)?.split(",")[0]?.trim() ?? "";
}

/** Public site origin for OAuth redirects. Prefer proxy host (Render/Vercel) over internal localhost. */
export function requestSiteOrigin(request: OriginRequest): string {
  const forwardedHost = firstHeader(request.headers, "x-forwarded-host").toLowerCase();
  const forwardedProto = firstHeader(request.headers, "x-forwarded-proto").toLowerCase();
  const host = (forwardedHost || request.nextUrl.host).split(":")[0].toLowerCase();
  const protocol = forwardedProto ? `${forwardedProto}:` : request.nextUrl.protocol;
  const isLocal = host === "localhost" || host.startsWith("127.");

  // Render (and similar) often present nextUrl.host as localhost behind the proxy.
  if (isLocal) {
    const configured = publicSiteOrigin();
    try {
      const configuredHost = new URL(configured).hostname.toLowerCase();
      if (configuredHost && configuredHost !== "localhost" && !configuredHost.startsWith("127.")) {
        return configured;
      }
    } catch {
      /* fall through to localhost for local `next dev` */
    }
    return `${protocol}//${host}`;
  }

  if (liveSiteHost(host) || isVercelPreviewHost(host) || isRenderHost(host)) {
    return `${protocol}//${host}`;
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
