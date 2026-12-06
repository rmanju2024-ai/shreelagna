import Link from "next/link";
import { DESK_PAGE_SIZE } from "@/lib/desk/pager";
import { btnGhost } from "@/lib/ui/classes";

export function DeskPager({
  path,
  page,
  count,
  param = "page",
  extra = {},
  size = DESK_PAGE_SIZE,
  always = true,
}: {
  path: string;
  page: number;
  count: number;
  param?: string;
  extra?: Record<string, string>;
  size?: number;
  always?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(Math.max(0, count) / size));
  function href(next: number) {
    const q = new URLSearchParams(extra);
    if (next > 1) q.set(param, String(next));
    else q.delete(param);
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  }

  if (page > pages) return (
    <nav className="desk-pager" aria-label="Pages">
      <Link href={href(pages)} prefetch={false} scroll={false} className={btnGhost}>Go to the last available page</Link>
    </nav>
  );
  if ((!always && pages <= 1) || count <= 0) return null;
  const start = (page - 1) * size + 1;
  const end = Math.min(page * size, count);

  return (
    <nav className="desk-pager" aria-label="Pages">
      {page > 1 ? (
        <Link href={href(page - 1)} prefetch={false} scroll={false} className={btnGhost}>
          Previous
        </Link>
      ) : (
        <span className={`${btnGhost} is-off`} aria-disabled="true">
          Previous
        </span>
      )}
      <span>
        Showing {start}–{end} of {count}
      </span>
      {page < pages ? (
        <Link href={href(page + 1)} prefetch={false} scroll={false} className={btnGhost}>
          Next
        </Link>
      ) : (
        <span className={`${btnGhost} is-off`} aria-disabled="true">
          Next
        </span>
      )}
    </nav>
  );
}
