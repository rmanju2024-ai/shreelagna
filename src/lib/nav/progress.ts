/** Shared progress signals for soft navigations that are not `<a>` clicks (forms, actions). */

export const NAV_PROGRESS_START = "mc-nav-progress";
export const NAV_PROGRESS_DONE = "mc-nav-done";

export function startNavProgress() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NAV_PROGRESS_START));
}

export function endNavProgress() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NAV_PROGRESS_DONE));
}
