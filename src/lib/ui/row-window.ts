/** Sliding window start for horizontal card rows (Inbox and similar). */
export const DISCOVER_ROW_WINDOW = 4;

export function discoverRowStart(
  current: number,
  delta: number,
  count: number,
  visible = DISCOVER_ROW_WINDOW,
) {
  const max = Math.max(0, count - Math.max(1, visible));
  return Math.min(max, Math.max(0, current + delta));
}
