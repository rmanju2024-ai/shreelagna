const KEY = "mc.profile-trail";
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

type Trail = { hrefs: string[]; at: number };

const SAFE_HREF = /^\/browse\/[A-Za-z0-9-]+(?:\?[^#\s]*)?$/;

export function profileIdFromHref(href: string): string | null {
  const match = /^\/browse\/([A-Za-z0-9-]+)/.exec(href);
  return match ? match[1] : null;
}

/** Remember the on-screen order of profiles so the open profile can swipe to its neighbours. */
export function saveProfileTrail(hrefs: string[]) {
  try {
    const clean = hrefs.filter((href) => SAFE_HREF.test(href));
    const trail: Trail = { hrefs: clean, at: Date.now() };
    window.sessionStorage.setItem(KEY, JSON.stringify(trail));
  } catch {
    /* storage unavailable */
  }
}

export function readProfileNeighbours(profileId: string): { prev: string | null; next: string | null; warm: string[]; index: number; total: number } | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const trail = JSON.parse(raw) as Trail;
    if (!Array.isArray(trail.hrefs) || Date.now() - trail.at > MAX_AGE_MS) return null;
    const hrefs = trail.hrefs.filter((href) => SAFE_HREF.test(href));
    const index = hrefs.findIndex((href) => profileIdFromHref(href) === profileId);
    if (index < 0 || hrefs.length < 2) return null;
    return {
      prev: index > 0 ? hrefs[index - 1] : null,
      next: index < hrefs.length - 1 ? hrefs[index + 1] : null,
      warm: [hrefs[index + 1], hrefs[index + 2], hrefs[index - 1]].filter((href): href is string => Boolean(href)),
      index,
      total: hrefs.length,
    };
  } catch {
    return null;
  }
}
