const STARTER_NAMES = new Set(["new profile", "another profile", "unnamed profile", "member"]);

function titleWords(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
    .slice(0, 120);
}

/** Local part of the login email as a readable name, e.g. ram.iyer@gmail.com → Ram Iyer. */
export function nameFromLoginEmail(email: string | null | undefined): string {
  const local = String(email ?? "")
    .split("@")[0]
    .replace(/[0-9]+/g, " ")
    .replace(/[._+\-]+/g, " ")
    .trim();
  const named = titleWords(local);
  return named.length >= 2 ? named : "";
}

export function googleAccountName(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const record = meta as Record<string, unknown>;
  for (const key of ["full_name", "name", "given_name"] as const) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length >= 2 && !value.includes("@")) {
      return value.trim().replace(/\s+/g, " ").slice(0, 120);
    }
  }
  return "";
}

/** Default profile name: email local-part first, then Google / display name. */
export function defaultProfileName(opts: {
  email?: string | null;
  displayName?: string | null;
  googleName?: string | null;
}): string {
  const fromEmail = nameFromLoginEmail(opts.email);
  if (fromEmail) return fromEmail;
  const google = String(opts.googleName ?? "").trim().replace(/\s+/g, " ");
  if (google.length >= 2 && !google.includes("@") && !STARTER_NAMES.has(google.toLowerCase())) {
    return google.slice(0, 120);
  }
  const display = String(opts.displayName ?? "").trim().replace(/\s+/g, " ");
  if (display.length >= 2 && !display.includes("@") && !STARTER_NAMES.has(display.toLowerCase())) {
    return display.slice(0, 120);
  }
  return "Member";
}

export function isStarterProfileName(name: string | null | undefined): boolean {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return true;
  return STARTER_NAMES.has(trimmed.toLowerCase());
}

/** Unfinished create drafts we may reopen — including the email-default name. */
export function isReusableCreateDraftName(
  name: string | null | undefined,
  loginName: string | null | undefined,
): boolean {
  if (isStarterProfileName(name)) return true;
  const stored = String(name ?? "").trim();
  const login = String(loginName ?? "").trim();
  return Boolean(login) && stored.toLowerCase() === login.toLowerCase();
}

export function pickReusableCreateDraft<T extends { status?: string | null; subject_full_name?: string | null }>(
  listed: T[],
  loginName: string,
): T | undefined {
  const matches = listed.filter(
    (row) => row.status === "draft" && isReusableCreateDraftName(row.subject_full_name, loginName),
  );
  return matches[matches.length - 1];
}

export function surnameFromFullName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return "";
  return parts[parts.length - 1].slice(0, 80);
}

export function shownProfileName(
  stored: string | null | undefined,
  login: { email?: string | null; displayName?: string | null; googleName?: string | null },
): string {
  if (!isStarterProfileName(stored)) return String(stored).trim();
  return defaultProfileName(login);
}

/** Fill empty / starter name and surname from the profile owner — never from a staff login. */
export function applyDraftIdentity(
  raw: { subject_full_name?: unknown; surname?: unknown },
  opts: {
    storedName?: string | null;
    storedSurname?: string | null;
    email?: string | null;
    displayName?: string | null;
    googleName?: string | null;
  },
): void {
  const fallback = defaultProfileName(opts);
  if (isStarterProfileName(String(raw.subject_full_name ?? ""))) {
    raw.subject_full_name = isStarterProfileName(opts.storedName) ? fallback : String(opts.storedName ?? "").trim();
  }
  const submitted = String(raw.surname ?? "").trim();
  if (!submitted || submitted === "—") {
    const stored = String(opts.storedSurname ?? "").trim();
    raw.surname = stored && stored !== "—" ? stored : surnameFromFullName(String(raw.subject_full_name ?? fallback));
  }
}
