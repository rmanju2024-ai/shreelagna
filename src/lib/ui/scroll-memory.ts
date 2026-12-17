const KEY = "mc.scroll-map";
const MAX_ENTRIES = 40;

let wantsRestore = false;

function here() {
  return `${window.location.pathname}${window.location.search}`;
}

function readMap(): Record<string, number> {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map && typeof map === "object" ? map : {};
  } catch {
    return {};
  }
}

/** Remember how far this page is scrolled, so Close and Back can return to the same place. */
export function rememberScroll() {
  if (typeof window === "undefined") return;
  try {
    const map = readMap();
    const url = here();
    delete map[url];
    map[url] = Math.round(window.scrollY || document.documentElement.scrollTop || 0);
    const keys = Object.keys(map);
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) delete map[old];
    window.sessionStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable */
  }
}

/** The next page change is a return to an earlier page: keep its place instead of jumping to the top. */
export function requestScrollRestore() {
  wantsRestore = true;
  window.setTimeout(() => {
    wantsRestore = false;
  }, 3000);
}

/** Returns the saved position for this page when a return was requested, otherwise null. */
export function takeScrollRestore(): number | null {
  if (!wantsRestore) return null;
  wantsRestore = false;
  const y = readMap()[here()];
  return typeof y === "number" && y > 0 ? y : null;
}

export function restoreScroll(y: number) {
  let tries = 0;
  const step = () => {
    window.scrollTo(0, y);
    tries += 1;
    if (tries < 12 && Math.abs((window.scrollY || 0) - y) > 2) window.setTimeout(step, 100);
  };
  step();
}
