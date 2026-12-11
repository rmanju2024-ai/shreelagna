"use client";

import { logMemberMediaChange, refreshProfileCompleteness, removeOwnMedia } from "@/app/app/profiles/actions";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SITE_BRAND } from "@/lib/brand";
import { stampPhotoFile } from "@/lib/media/stamp-photo";
import { canAddPhoto, MAX_PHOTOS_PER_PROFILE } from "@/lib/profile/caps";
import { btnGhost, cardClass } from "@/lib/ui/classes";
import { MediaBusy, yieldToPaint } from "@/components/media-busy";

type Photo = { id: string; storage_path: string; status?: string | null };

export function PhotoManager({
  profileId,
  userId,
  photos,
  compact = false,
  watermark,
}: {
  profileId: string;
  userId: string;
  photos: Photo[];
  compact?: boolean;
  watermark?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const [album, setAlbum] = useState(photos);
  const supabase = createClient();
  const publicBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/profile-media/`;

  useEffect(() => {
    setAlbum(photos);
  }, [photos]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    if (!canAddPhoto(album.length)) {
      setError(`Maximum ${MAX_PHOTOS_PER_PROFILE} photos.`);
      return;
    }
    setBusy(true);
    setError(null);
    setNote("Preparing your photograph…");
    await yieldToPaint();
    try {
      const remaining = MAX_PHOTOS_PER_PROFILE - album.length;
      const picked = [...files].slice(0, remaining);
      for (const file of picked) {
        if (!file.type.startsWith("image/")) {
          setError("Only images, please.");
          continue;
        }
        setNote("Labelling your photograph…");
        const stamped = await stampPhotoFile(file, (watermark ?? "").trim() || SITE_BRAND);
        setNote("Uploading your photograph…");
        const path = `${userId}/${profileId}/${crypto.randomUUID()}-${stamped.name.replace(/[^\w.-]+/g, "")}`;
        const up = await supabase.storage.from("profile-media").upload(path, stamped, {
          upsert: false,
          contentType: stamped.type,
        });
        if (up.error) {
          setError(
            "Photos could not be saved. Please try again in a little while.",
          );
          break;
        }
        const ins = await supabase.from("media").insert({
          profile_id: profileId,
          kind: "photo",
          status: "pending",
          storage_path: path,
          is_primary: album.length === 0,
          byte_size: stamped.size,
        });
        if (ins.error) {
          await supabase.storage.from("profile-media").remove([path]);
          setError(ins.error.message);
          break;
        }
        await logMemberMediaChange(profileId, "photo", "added");
      }
      router.refresh();
      await refreshProfileCompleteness(profileId);
    } finally {
      setBusy(false);
      setNote(null);
    }
  }

  async function replace(photo: Photo, files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Only images, please.");
      return;
    }
    setBusy(true);
    setError(null);
    setNote("Preparing your photograph…");
    await yieldToPaint();
    try {
      setNote("Labelling your photograph…");
      const stamped = await stampPhotoFile(file, (watermark ?? "").trim() || SITE_BRAND);
      setNote("Uploading your photograph…");
      const path = `${userId}/${profileId}/${crypto.randomUUID()}-${stamped.name.replace(/[^\w.-]+/g, "")}`;
      const up = await supabase.storage.from("profile-media").upload(path, stamped, {
        upsert: false,
        contentType: stamped.type,
      });
      if (up.error) {
        setError("Photos could not be saved. Please try again in a little while.");
        return;
      }
      const ins = await supabase.from("media").insert({
        profile_id: profileId,
        kind: "photo",
        status: "pending",
        storage_path: path,
        is_primary: album[0]?.id === photo.id,
        byte_size: stamped.size,
      });
      if (ins.error) {
        await supabase.storage.from("profile-media").remove([path]);
        setError(ins.error.message);
        return;
      }
      setNote("Removing the previous photograph…");
      const cleared = await removeOwnMedia(profileId, photo.id);
      if (!cleared.ok) {
        setError(cleared.error || "The new photo saved, but the old one could not be cleared.");
        return;
      }
      await logMemberMediaChange(profileId, "photo", "replaced");
      router.refresh();
      await refreshProfileCompleteness(profileId);
    } finally {
      setBusy(false);
      setNote(null);
    }
  }

  async function remove(photo: Photo) {
    setBusy(true);
    setError(null);
    setNote("Removing photograph…");
    try {
      const result = await removeOwnMedia(profileId, photo.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAlbum((rows) => rows.filter((row) => row.id !== photo.id));
      router.refresh();
    } finally {
      setBusy(false);
      setNote(null);
    }
  }

  return (
    <div className={compact ? "mt-6" : "mt-10"}>
      <MediaBusy label={busy ? note || "Please wait…" : null} />
      {compact ? null : (
        <>
          <h2 className="font-[family-name:var(--font-display)] text-2xl">Photographs</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            One clear photograph is enough. More pictures are optional.
          </p>
        </>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {album.map((p) => (
          <figure key={p.id} className={`${cardClass} overflow-hidden !p-0`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${publicBase}${p.storage_path}`}
              alt=""
              className="aspect-[3/4] w-full object-cover"
            />
            {p.status === "rejected" ? <p className="px-3 pt-3 text-sm font-medium text-[#6f1d1b]">Not accepted. Replace this photo.</p> : null}
            <button
              type="button"
              className={`${btnGhost} m-3 w-[calc(100%-1.5rem)]`}
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void remove(p);
              }}
            >
              Remove
            </button>
            <label className={`${btnGhost} mx-3 mb-3 w-[calc(100%-1.5rem)] text-center`}>
              Replace
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onClick={(e) => {
                  (e.currentTarget as HTMLInputElement).value = "";
                }}
                onChange={(e) => void replace(p, e.target.files)}
              />
            </label>
          </figure>
        ))}
        {canAddPhoto(album.length) ? (
          <label
            className={`${cardClass} photo-drop ${dropOver ? "is-over" : ""} flex min-h-[16rem] cursor-pointer flex-col items-center justify-center px-4 text-center`}
            onDragOver={(e) => {
              e.preventDefault();
              setDropOver(true);
            }}
            onDragLeave={() => setDropOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDropOver(false);
              onFiles(e.dataTransfer.files);
            }}
          >
            <span className="font-[family-name:var(--font-display)] text-xl">
              {busy ? "Saving…" : dropOver ? "Release to add" : "Drop a photo"}
            </span>
            <span className="mt-2 text-sm text-[var(--muted)]">or choose a file · JPEG, PNG, WebP</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => onFiles(e.target.files)}
            />
          </label>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-red-800">{error}</p> : null}
    </div>
  );
}
