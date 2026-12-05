import { DeskLane } from "@/app/desk/desk-lane";
import { MediaReviewControls, MediaReviewForm } from "@/app/desk/media/review-controls";
import { loadMediaQueue } from "@/app/desk/media/queue";
import { requireDesk } from "@/lib/desk/access";
import { mediaRejectLabel } from "@/lib/desk/media-review";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnGhost, cardClass } from "@/lib/ui/classes";
import Link from "next/link";
import { profileOpenHref } from "@/lib/ui/dismiss";

function mediaKindLabel(kind: string) {
  if (kind === "audio") return "Voice";
  if (kind === "video") return "Video";
  if (kind === "photo") return "Photo";
  return "File";
}

export default async function DeskMediaPage({ searchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const desk = await requireDesk("/desk/media");
  if (!desk.allowed) return null;
  const queue = await loadMediaQueue(createServiceClient() ?? desk.supabase, await searchParams);

  return (
    <section className="desk-panel">
      <DeskLane kind="queue" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Media</p>
          <h2>Changes</h2>
        </div>
        <p>{queue.loaded ? `${queue.rows.length} pending on this page` : "Not loaded"}</p>
      </header>
      <MediaReviewControls>
        {!queue.loaded ? (
          <p className="desk-empty" role="alert">Could not load the media queue. Refresh to try again.</p>
        ) : queue.rows.length ? (
          <>
            <ul className="desk-media-grid">
              {queue.rows.map((row) => (
                <li key={row.id} className={`${cardClass} desk-media-card`}>
                  <p className="desk-media-change">
                    {mediaKindLabel(row.kind)}{row.profile.status === "on_hold" ? " · Profile on hold" : ""}
                  </p>
                  <p className="desk-ticket-name">{row.profile.subject_full_name || "Unnamed"}</p>
                  <p className="desk-ticket-meta">
                    {row.profile.member_code || row.profile_id} · {formatIstDateTime(row.created_at)}
                  </p>
                  {row.review_reason ? <p className="desk-ticket-flags">{mediaRejectLabel(row.review_reason)}</p> : null}
                  <MediaReviewForm id={row.id} kind={row.kind} />
                  <Link href={profileOpenHref(row.profile_id, "desk")} className="desk-media-preview">
                    Open profile
                  </Link>
                </li>
              ))}
            </ul>
            {queue.previous || queue.next ? (
              <nav className="desk-media-actions" aria-label="Media queue pages">
                {queue.previous ? <Link className={btnGhost} href={queue.previous}>Previous page</Link> : null}
                {queue.next ? <Link className={btnGhost} href={queue.next}>Next page</Link> : null}
              </nav>
            ) : null}
          </>
        ) : (
          <p className="desk-empty">
            {queue.hasCursor ? <>None waiting on this page. <Link href="/desk/media">Back to the first page</Link></> : "None waiting."}
          </p>
        )}
      </MediaReviewControls>
    </section>
  );
}
