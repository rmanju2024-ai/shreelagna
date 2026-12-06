export const SITE_NAME = "MarriageConnect";
export const SITE_TLD = ".in";
export const SITE_BRAND = `${SITE_NAME}${SITE_TLD}`;
export const SITE_TAGLINE = "Love begins here";
export const SITE_PROMISE = "A kind place to begin a marriage.";
/** Signed-in Home line under the time greeting. */
export const SITE_DAY_LINE = "Have a kind day today.";
/** Temporary public support inbox — replace with care@marriageconnect.in when ready. */
export const SUPPORT_EMAIL = "care.marriageconnect@gmail.com";

export function watermarkLine(name?: string | null): string {
  const who = (name ?? "").trim();
  return who ? `${who} · ${SITE_BRAND}` : SITE_BRAND;
}
