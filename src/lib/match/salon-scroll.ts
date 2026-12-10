/** Pin the chat message stage to the latest line (composer stays in view below). */
export function pinChatStageToEnd(stage: HTMLElement) {
  stage.scrollTop = stage.scrollHeight;
}

/**
 * Open / follow-end scroll that survives flex layout settling.
 * Retries across frames and a short settle window, then disconnects.
 */
export function scheduleChatStagePin(
  getStage: () => HTMLElement | null,
  options?: { shouldPin?: () => boolean; settleMs?: number },
): () => void {
  const shouldPin = options?.shouldPin ?? (() => true);
  const settleMs = options?.settleMs ?? 360;
  let cancelled = false;

  const pin = () => {
    if (cancelled || !shouldPin()) return;
    const stage = getStage();
    if (stage) pinChatStageToEnd(stage);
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
  const timers = [48, 140, settleMs].map((ms) => window.setTimeout(pin, ms));

  const stage = getStage();
  const ro =
    stage && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => pin())
      : null;
  if (stage && ro) ro.observe(stage);
  const stopRo = window.setTimeout(() => ro?.disconnect(), settleMs + 80);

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
