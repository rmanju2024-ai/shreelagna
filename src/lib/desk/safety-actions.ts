export function pairIsBlocked(
  blocks: { blocker: string; blocked: string }[],
  left: string,
  right: string,
): boolean {
  if (!left || !right) return false;
  const has = (from: string, to: string) => blocks.some((row) => row.blocker === from && row.blocked === to);
  return has(left, right) && has(right, left);
}

export function orderedProfilePair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function parseSafetyEnforce(form: {
  hide?: unknown;
  block?: unknown;
  freeze?: unknown;
}): { hide: boolean; block: boolean; freeze: boolean } {
  const on = (value: unknown) => String(value ?? "") === "on" || String(value ?? "") === "true" || String(value ?? "") === "1";
  return { hide: on(form.hide), block: on(form.block), freeze: on(form.freeze) };
}
