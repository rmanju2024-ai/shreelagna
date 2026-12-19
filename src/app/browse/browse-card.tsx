"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MAX_PHOTOS_PER_PROFILE } from "@/lib/profile/caps";
import { rememberDiscoverPort } from "@/lib/ui/discover-scrollport";
import { saveProfileTrail } from "@/lib/ui/profile-trail";

export const BROWSE_PHOTO_ROTATE_MS = 10_000;
const NEW_PROFILE_MS = 30 * 24 * 60 * 60 * 1000;

export type BrowseCardNote = {
  id: string;
  href: string;
  name: string;
  photoUrl?: string | null;
  photoUrls?: string[] | null;
  photoHidden?: boolean;
  lastOnline?: string | null;
  age?: string | null;
  height?: string | null;
  religion?: string | null;
  community?: string | null;
  city?: string | null;
  state?: string | null;
  education?: string | null;
  occupation?: string | null;
  score?: string | null;
  matchPercent?: number | null;
  date_of_birth?: string | null;
  current_country?: string | null;
  diet?: string | null;
  income_band?: string | null;
  profile_type?: string | null;
  created_at?: string | null;
  last_seen_at?: string | null;
  subscribed?: boolean;
  complete?: boolean;
  /** Per-tab Kundali label such as "Kundali 24/36"; set only for Kundali-qualified rows. */
  kundali?: string | null;
  /** One short line saying why this card is in the current tab, e.g. "92% match" or "12 km". */
  reason?: string | null;
  reviewing?: boolean;
  interestNote?: string | null;
  staff?: {
    memberCode: string | null;
    completePct: number;
    filled: number;
    total: number;
    ready: boolean;
    allFields?: boolean;
    nextGap: string | null;
    cover: string;
    income: string | null;
  };
};

export function browseCardAlbum(note: BrowseCardNote): string[] {
  const urls = (note.photoUrls ?? []).filter(Boolean);
  if (urls.length) return [...new Set(urls)].slice(0, MAX_PHOTOS_PER_PROFILE);
  return note.photoUrl ? [note.photoUrl] : [];
}

/** Soft highlight only — never a filter or gate. */
export function isFeaturedBrowseCard(note: BrowseCardNote): boolean {
  return !note.staff && !note.reviewing && note.subscribed === true;
}

/** One corner tag per card: the first that applies of Featured, New, then Kundali. */
export function browseCardTag(note: BrowseCardNote, now = Date.now()): { kind: "featured" | "new" | "kundali"; text: string } | null {
  if (note.staff || note.reviewing) return null;
  if (isFeaturedBrowseCard(note)) return { kind: "featured", text: "Featured" };
  const created = note.created_at ? Date.parse(note.created_at) : NaN;
  if (Number.isFinite(created) && now - created >= 0 && now - created <= NEW_PROFILE_MS) return { kind: "new", text: "New" };
  if (note.kundali) return { kind: "kundali", text: note.kundali };
  return null;
}

function chips(note: BrowseCardNote): string[] {
  const kind = note.profile_type === "vara" ? "Groom" : note.profile_type === "vadhu" ? "Bride" : "";
  if (note.reviewing) {
    return [kind, [note.religion, note.community].filter(Boolean).join(" · "), "Under review"].filter(Boolean);
  }
  return [
    kind,
    [note.religion, note.community].filter(Boolean).join(" · "),
    note.education ?? "",
    note.occupation ?? "",
  ].filter(Boolean);
}

function CardPhoto({
  note,
  priority,
}: {
  note: BrowseCardNote;
  priority: boolean;
}) {
  const album = browseCardAlbum(note);
  const photoRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const photo = photoRef.current;
    if (album.length < 2 || !photo || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let timer: number | undefined;
    function sync() {
      if (visible && !motion.matches && !document.hidden) {
        timer ??= window.setInterval(() => {
          setIndex((current) => (current + 1) % album.length);
        }, BROWSE_PHOTO_ROTATE_MS);
      } else {
        window.clearInterval(timer);
        timer = undefined;
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(photo);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.clearInterval(timer);
    };
  }, [album.length]);
  const shown = album[index] ?? album[0];
  const staffPct = note.staff?.completePct;
  const tag = browseCardTag(note);
  return (
    <div className="sx-photo" ref={photoRef}>
      {shown ? (
        <span className="sx-photo-album">
          {/* Same plain image as Interests. The optimizer was leaving these cards blank. */}
          <img key={shown} src={shown} alt="" className="is-on" loading={priority ? "eager" : "lazy"} decoding="async" />
        </span>
      ) : note.photoHidden ? (
        <span className="sx-photo-held">
          <i aria-hidden>✦</i>
          {note.reviewing ? "Under review" : "Photo hidden"}
        </span>
      ) : (
        <span className="sx-initial">{note.name.slice(0, 1)}</span>
      )}
      {staffPct != null ? <b className="sx-badge">{`${staffPct}% profile`}</b> : null}
      {tag ? <em className={`sx-featured is-${tag.kind}`}>{tag.text}</em> : null}
      {album.length > 1 ? (
        <span className="sx-photo-dots" aria-hidden>
          {album.map((src, i) => (
            <i key={src} className={i === index ? "is-on" : undefined} />
          ))}
        </span>
      ) : null}
    </div>
  );
}

function StaffFacts({ staff }: { staff: NonNullable<BrowseCardNote["staff"]> }) {
  return (
    <div className="sx-staff">
      <p className="sx-staff-complete">
        <span>{`Profile ${staff.filled}/${staff.total} · ${staff.completePct}%`}</span>
        <b className={staff.ready ? "is-ready" : "is-gap"}>{staff.ready ? "Ready" : "Incomplete"}</b>
      </p>
      <span className="sx-staff-meter" aria-hidden>
        <i style={{ width: `${staff.completePct}%` }} />
      </span>
      <ul className="sx-staff-facts">
        {staff.memberCode ? <li>{`ID ${staff.memberCode}`}</li> : null}
        <li>{staff.cover}</li>
        {staff.income ? <li>{staff.income}</li> : null}
      </ul>
      {staff.nextGap && !staff.ready ? <p className="sx-staff-gap">{`Next: ${staff.nextGap}`}</p> : null}
    </div>
  );
}

export function BrowseCard({ note, priority = false, trail }: { note: BrowseCardNote; priority?: boolean; trail?: string[] }) {
  const place = [note.city, note.state].filter(Boolean).join(", ");
  const facts = [note.age, note.height].filter(Boolean).join(" · ");
  const featured = isFeaturedBrowseCard(note);
  return (
    <li className={`sx-card${note.staff ? " is-staff" : ""}${featured ? " is-featured" : ""}`}>
      {/* prefetch stays off: profile RSC records profile_views / owner alerts on fetch. */}
      <Link
        href={note.href}
        className="sx-card-link"
        prefetch={false}
        scroll={false}
        onPointerDown={(event) => {
          rememberDiscoverPort();
          const list = event.currentTarget.closest("ul");
          if (trail?.length) {
            saveProfileTrail(trail);
          } else if (list) {
            saveProfileTrail(
              Array.from(list.querySelectorAll<HTMLAnchorElement>("a.sx-card-link"), (a) => a.getAttribute("href") ?? ""),
            );
          }
        }}
      >
        <CardPhoto note={note} priority={priority} />
        <div className="sx-body">
          <div className="sx-card-identity">
            <h3 className="sx-card-name">{note.name}</h3>
            {facts ? <p className="sx-card-facts">{facts}</p> : null}
          </div>
          {place ? <p className="sx-place">{place}</p> : null}
          <ul className="sx-tags">
            {chips(note).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {note.reason ? <p className="sx-reason">{note.reason}</p> : null}
          {note.staff ? <StaffFacts staff={note.staff} /> : null}
          {note.interestNote ? <p className="sx-interest-tip">{note.interestNote}</p> : null}
          <div className="sx-foot">
            <em>View profile →</em>
          </div>
        </div>
      </Link>
    </li>
  );
}
