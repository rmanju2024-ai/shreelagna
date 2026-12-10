/** Pin the chat message stage to the latest line (composer stays in view below). */
export function pinChatStageToEnd(stage: HTMLElement, _end?: HTMLElement | null) {
  // Scroll only the stage. Never call scrollIntoView here — that scrolls the page
  // and pulls the blue thread head over Inbox tabs / the Finish-profile banner.
  stage.scrollTop = stage.scrollHeight;
}

/**
 * Open / follow-end scroll that survives flex layout settling.
 * Retries across frames and a short settle window, then disconnects.
 */
export function scheduleChatStagePin(
  getStage: () => HTMLElement | null,
  options?: {
    shouldPin?: () => boolean;
    settleMs?: number;
    getEnd?: () => HTMLElement | null;
  },
): () => void {
  const shouldPin = options?.shouldPin ?? (() => true);
  const settleMs = options?.settleMs ?? 480;
  let cancelled = false;

  const pin = () => {
    if (cancelled || !shouldPin()) return;
    const stage = getStage();
    if (stage) pinChatStageToEnd(stage, options?.getEnd?.() ?? null);
  };

  pin();
  let nestedRaf = 0;
  const raf =
    typeof requestAnimationFrame === "function"
      ? requestAnimationFrame(() => {
          pin();
          nestedRaf =
            typeof requestAnimationFrame === "function" ? requestAnimationFrame(pin) : 0;
        })
      : 0;
  const timers = [48, 120, 240, settleMs].map((ms) => window.setTimeout(pin, ms));

  const stage = getStage();
  const ro =
    stage && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => pin())
      : null;
  if (stage && ro) ro.observe(stage);
  const stopRo = window.setTimeout(() => ro?.disconnect(), settleMs + 120);

  return () => {
    cancelled = true;
    if (typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(nestedRaf);
    }
    for (const id of timers) window.clearTimeout(id);
    window.clearTimeout(stopRo);
    ro?.disconnect();
  };
}
