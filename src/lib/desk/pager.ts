export const DESK_PAGE_SIZE = 20;
const MAX_OFFSET = 2_147_483_647;

export function deskPage(raw?: string | null): number {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 && n <= Math.floor(MAX_OFFSET / DESK_PAGE_SIZE) ? n : 1;
}

export function deskRange(page: number, size = DESK_PAGE_SIZE): { from: number; to: number } {
  const from = (Math.max(1, page) - 1) * size;
  return { from, to: from + size - 1 };
}
