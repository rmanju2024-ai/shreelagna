/** Parse a lakh amount from income band or hope floor labels. */
export function incomeAmountLakh(label: string | null | undefined): number | null {
  if (!label?.trim()) return null;
  if (/prefer not|student|not earning/i.test(label)) return null;
  const crore = /crore|\bcr\b/i.test(label);
  const numbers = label.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (!numbers.length) return null;
  const amount = Math.max(...numbers);
  return crore ? amount * 100 : amount;
}

/** True for partner/filter floors like "More than ₹15 lakh". */
export function isIncomeFloorLabel(label: string): boolean {
  return /^(more|greater)\s+than\b|^above\b/i.test(label.trim());
}

/** Display + storage label: accept legacy "Greater than" as "More than". */
export function normalizeHopeIncomeLabel(label: string): string {
  return label.replace(/^Greater than\b/i, "More than");
}

/**
 * Browse/partner income filter: floors mean “this much or higher”.
 * Exact closed bands still match when chosen (legacy saved filters).
 */
export function incomeFitsBrowseFilter(
  profileBand: string | null | undefined,
  selected: string[],
): boolean {
  if (!selected.length) return true;
  const mine = (profileBand ?? "").trim();
  const exact = selected.some((item) => item.trim().localeCompare(mine, "en", { sensitivity: "base" }) === 0);
  if (exact) return true;
  const profile = incomeAmountLakh(profileBand);
  if (profile == null) return false;
  return selected.some((item) => {
    const floor = incomeAmountLakh(item);
    if (floor == null) return false;
    if (isIncomeFloorLabel(item) || /^above\b/i.test(item.trim())) return profile >= floor;
    if (/^up to\b/i.test(item.trim())) return profile <= floor;
    // Closed band used as a filter — already handled by exact; treat as floor from its top.
    return profile >= floor;
  });
}

/** Partner hope: my income band satisfies their "More than …" floors. */
export function incomeFitsHope(profileBand: string | null | undefined, hopes: string[], anyLabel: string): boolean {
  if (!hopes.length || hopes.some((item) => item.trim().localeCompare(anyLabel, "en", { sensitivity: "base" }) === 0)) {
    return true;
  }
  return incomeFitsBrowseFilter(profileBand, hopes.map(normalizeHopeIncomeLabel));
}
