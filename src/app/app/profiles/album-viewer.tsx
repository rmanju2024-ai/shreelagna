"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { logMemberMediaChange, refreshProfileCompleteness, removeOwnMedia } from "@/app/app/profiles/actions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { SITE_BRAND } from "@/lib/brand";
import { stampPhotoFile } from "@/lib/media/stamp-photo";
import { canAddPhoto, MAX_PHOTOS_PER_PROFILE } from "@/lib/profile/caps";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { btnClose, cardClass } from "@/lib/ui/classes";
import { MediaBusy, yieldToPaint } from "@/components/media-busy";

export type AlbumPhoto = { id: string; storage_path: string; previewUrl?: string };

type Photo = AlbumPhoto;

/** Stamp and store album photos. Used after the member has already picked files. */
export async function saveAlbumPhotos(input: {
  userId: string;
  profileId: string;
  files: FileList | File[] | null;
  watermark?: string;
  existing?: AlbumPhoto[];
  replace?: AlbumPhoto | null;
  onNote?: (note: string) => void;
}): Promise<{ photos: AlbumPhoto[]; error: string | null }> {
  const files = input.files ? [...input.files] : [];
  if (!files.length) return { photos: input.existing ?? [], error: null };
  const supabase = createClient();
  let working = [...(input.existing ?? [])];
  if (!input.replace && !canAddPhoto(working.length)) {
    return { photos: working, error: `Album holds up to ${MAX_PHOTOS_PER_PROFILE} photos.` };
  }
  const remaining = input.replace ? 1 : MAX_PHOTOS_PER_PROFILE - working.length;
  let error: string | null = null;
  for (const file of files.slice(0, remaining)) {
    if (!file.type.startsWith("image/")) {
      error = "Photos should be JPEG, PNG or WebP.";
      continue;
    }
    input.onNote?.("Labelling your photo…");
    const stamped = await stampPhotoFile(file, (input.watermark ?? "").trim() || SITE_BRAND);
    input.onNote?.("Uploading your photo…");
    const path = `${input.userId}/${input.profileId}/photo-${crypto.randomUUID()}-${stamped.name.replace(/[^\w.-]+/g, "")}`;
    const up = await supabase.storage.from("profile-media").upload(path, stamped, {
      upsert: false,
      contentType: stamped.type,
    });
    if (up.error) {
      error = "This photo could not be saved just now.";
      break;
    }
    const ins = await supabase
      .from("media")
      .insert({
        profile_id: input.profileId,
        kind: "photo",
        status: "pending",
        storage_path: path,
        is_primary: input.replace
          ? input.replace === working[0] || working.length <= 1
          : working.length === 0,
        byte_size: stamped.size,
      })
      .select("id, storage_path")
      .maybeSingle();
    if (ins.error || !ins.data?.id) {
      await supabase.storage.from("profile-media").remove([path]);
      error = "This photo could not be stored.";
      break;
    }
    const previewUrl = URL.createObjectURL(stamped);
    const saved: AlbumPhoto = { id: String(ins.data.id), storage_path: path, previewUrl };
    working = input.replace
      ? working.map((row) => (row.id === input.replace?.id ? saved : row))
      : [...working, saved];
    if (input.replace) {
      input.onNote?.("Removing the previous photo…");
      const cleared = await removeOwnMedia(input.profileId, input.replace.id);
      if (!cleared.ok) {
        error = cleared.error || "The new photo saved, but the old one could not be cleared.";
        break;
      }
      await logMemberMediaChange(input.profileId, "photo", "replaced");
    } else {
      await logMemberMediaChange(input.profileId, "photo", "added");
    }
  }
  return { photos: working, error };
}

export function AlbumPickControl({
  className,
  disabled,
  title,
  hint,
  onFiles,
  children,
}: {
  className: string;
  disabled?: boolean;
  title?: string;
  hint?: string;
  onFiles: (files: FileList | null) => void;
  children?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => {
          const input = inputRef.current;
          if (!input || disabled) return;
          input.value = "";
          input.click();
        }}
      >
        {children ?? (
          <>
            <p>{title}</p>
            {hint ? <span>{hint}</span> : null}
          </>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => onFiles(event.target.files)}
      />
    </>
  );
}

export function AlbumViewer({
  photos = [],
  profileId,
  userId,
  editable = false,
  framed = false,
  locked = false,
  gateExtras = false,
  watermark,
  onPhotosChange,
}: {
  photos: Photo[];
  profileId: string;
  userId?: string;
  editable?: boolean;
  framed?: boolean;
  locked?: boolean;
  gateExtras?: boolean;
  watermark?: string;
  onPhotosChange?: (photos: Photo[]) => void;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [lit, setLit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useMounted();
  const [album, setAlbum] = useState(() => (photos ?? []).slice(0, MAX_PHOTOS_PER_PROFILE));
  const photoSrc = (photo: Photo) =>
    photo.previewUrl || publicMediaUrl(photo.storage_path) || "";
  const total = album.length;
  const safeIndex = total ? Math.min(index, total - 1) : 0;
  const current = album[safeIndex];
  const extraGated = Boolean(gateExtras && safeIndex > 0);
  const slots = Array.from({ length: MAX_PHOTOS_PER_PROFILE }, (_, slot) => album[slot] ?? null);
  const hasMain = Boolean(slots[0]);

  function commitAlbum(next: Photo[]) {
    const clipped = next.slice(0, MAX_PHOTOS_PER_PROFILE);
    setAlbum(clipped);
    onPhotosChange?.(clipped);
  }

  const [seenPhotos, setSeenPhotos] = useState(photos);
  if (seenPhotos !== photos) {
    setSeenPhotos(photos);
    const incoming = (photos ?? []).slice(0, MAX_PHOTOS_PER_PROFILE);
    setAlbum((prev) => {
      if (incoming.length === 0 && prev.length > 0) return prev;
      return incoming.map((row) => {
        const kept = prev.find((item) => item.id === row.id || item.storage_path === row.storage_path);
        return kept?.previewUrl ? { ...row, previewUrl: kept.previewUrl } : row;
      });
    });
  }

  function go(delta: number) {
    if (!total) return;
    setIndex((i) => {
      const next = (i + delta + total) % total;
      if (lit && gateExtras && next > 0) return i;
      return next;
    });
  }


  useEffect(() => {
    if (!lit) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLit(false);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go only reads state through functional updates
  }, [lit, total]);

  async function uploadFiles(files: FileList | null, replace?: Photo | null) {
    if (!editable) return;
    if (!userId) {
      setError("This photo could not be saved. Open the profile again and try once more.");
      return;
    }
    if (!files?.length) return;
    if (!replace && !canAddPhoto(album.length)) {
      setError(`Album holds up to ${MAX_PHOTOS_PER_PROFILE} photos.`);
      return;
    }
    setBusy(true);
    setError(null);
    setNote("Preparing your photo…");
    await yieldToPaint();
    try {
      const saved = await saveAlbumPhotos({
        userId,
        profileId,
        files,
        watermark,
        existing: album,
        replace,
        onNote: setNote,
      });
      commitAlbum(saved.photos);
      if (saved.error) setError(saved.error);
      else setNote("Photo saved");
      await yieldToPaint();
      void refreshProfileCompleteness(profileId);
      router.refresh();
    } finally {
      setBusy(false);
      setNote(null);
    }
  }

  async function removePhoto(photo: Photo) {
    if (!editable || busy) return;
    setBusy(true);
    setError(null);
    setNote("Removing photo…");
    try {
      const result = await removeOwnMedia(profileId, photo.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      commitAlbum(album.filter((row) => row.id !== photo.id));
      setIndex(0);
      setLit(false);
      router.refresh();
    } finally {
      setBusy(false);
      setNote(null);
    }
  }

  if (editable) {
    return (
      <div className={framed ? `${cardClass} album-book` : "album-book"}>
        <MediaBusy label={busy ? note || "Please wait…" : null} />
        <p className="album-kicker">Album · up to {MAX_PHOTOS_PER_PROFILE}</p>
        <div className="album-slots" role="list" aria-label="Photo album">
          {slots.map((photo, slot) => {
            const waitForMain = slot > 0 && !hasMain;
            return (
            <div key={photo?.id ?? `empty-${slot}`} className={`album-slot${waitForMain ? " is-wait" : ""}`} role="listitem">
              {photo ? (
                <>
                  <figure className="album-stage album-slot-stage">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoSrc(photo) || undefined}
                      alt=""
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setIndex(slot);
                        setLit(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          setIndex(slot);
                          setLit(true);
                        }
                      }}
                    />
                    {slot === 0 ? <span className="album-slot-badge">Main</span> : null}
                  </figure>
                  <div className="album-slot-actions">
                    <AlbumPickControl
                      className="album-tool album-tool-file"
                      disabled={busy}
                      onFiles={(files) => void uploadFiles(files, photo)}
                    >
                      {busy ? "Saving…" : "Replace"}
                    </AlbumPickControl>
                    <button
                      type="button"
                      className="album-tool"
                      disabled={busy}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        void removePhoto(photo);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                <AlbumPickControl
                  className="album-stage album-empty album-add album-slot-stage"
                  disabled={busy || waitForMain}
                  title={
                    busy
                      ? "Saving…"
                      : slot === 0
                        ? "Add main photo"
                        : waitForMain
                          ? "Extra photo"
                          : "Add extra"
                  }
                  hint={
                    busy
                      ? "Please wait"
                      : waitForMain
                        ? "Unlocks after the main photo"
                        : "Tap to choose from the phone"
                  }
                  onFiles={(files) => void uploadFiles(files)}
                />
              )}
            </div>
            );
          })}
        </div>
        {note ? <p className="media-progress" role="status">{note}</p> : null}
        {error ? <p className="atelier-alert">{error}</p> : null}
        {mounted && lit && current
          ? createPortal(
              <div className="media-lightbox" role="dialog" aria-modal="true" aria-label="Photo">
                <button type="button" className={`media-lightbox-close ${btnClose}`} onClick={() => setLit(false)}>
                  Close
                </button>
                <div className="media-lightbox-stage">
                  <button type="button" className="media-lightbox-side is-prev" onClick={() => go(-1)} aria-label="Previous">
                    ‹
                  </button>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoSrc(current) || undefined} alt="" />
                  <button type="button" className="media-lightbox-side is-next" onClick={() => go(1)} aria-label="Next">
                    ›
                  </button>
                </div>
                <p className="media-lightbox-count">
                  {total ? `${safeIndex + 1} / ${total}` : ""}
                </p>
              </div>,
              document.body,
            )
          : null}
      </div>
    );
  }

  return (
    <div className={framed ? `${cardClass} album-book` : "album-book"}>
      <MediaBusy label={busy ? note || "Please wait…" : null} />
      <p className="album-kicker">Album · up to {MAX_PHOTOS_PER_PROFILE} photos</p>
      {current ? (
        <>
          <figure className={`album-stage${extraGated ? " is-gated" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoSrc(current) || undefined}
              alt=""
              role={extraGated ? undefined : "button"}
              tabIndex={extraGated ? undefined : 0}
              onClick={() => {
                if (!extraGated) setLit(true);
              }}
              onKeyDown={(e) => {
                if (extraGated) return;
                if (e.key === "Enter" || e.key === " ") setLit(true);
              }}
            />
            {extraGated ? (
              <Link href="/app/plans" className="album-gate-veil">
                Subscribe to view album
              </Link>
            ) : null}
            {total > 1 ? (
              <>
                <button type="button" className="album-nav album-nav-prev" onClick={() => go(-1)} aria-label="Previous photo">
                  ‹
                </button>
                <button type="button" className="album-nav album-nav-next" onClick={() => go(1)} aria-label="Next photo">
                  ›
                </button>
                <p className="album-count">
                  {safeIndex + 1} / {total}
                </p>
              </>
            ) : null}
          </figure>
          {note ? <p className="media-progress" role="status">{note}</p> : null}
        </>
      ) : locked ? (
        <div className="album-stage album-empty">
          <span className="album-lock" aria-hidden>
            🔒
          </span>
          <p>Photos are shown after interest is accepted</p>
        </div>
      ) : (
        <div className="album-stage album-empty">
          <p>No photos yet</p>
        </div>
      )}
      {error ? <p className="atelier-alert">{error}</p> : null}
      {mounted && lit && current
        ? createPortal(
            <div className="media-lightbox" role="dialog" aria-modal="true" aria-label="Photo">
              <button type="button" className={`media-lightbox-close ${btnClose}`} onClick={() => setLit(false)}>
                Close
              </button>
              <div className="media-lightbox-stage">
                <button type="button" className="media-lightbox-side is-prev" onClick={() => go(-1)} aria-label="Previous">
                  ‹
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoSrc(current) || undefined} alt="" />
                <button type="button" className="media-lightbox-side is-next" onClick={() => go(1)} aria-label="Next">
                  ›
                </button>
              </div>
              <p className="media-lightbox-count">
                {total ? `${safeIndex + 1} / ${total}` : ""}
              </p>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
