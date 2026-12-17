"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { logMemberMediaChange, refreshProfileCompleteness, removeOwnMedia, saveIntroChoice } from "@/app/app/profiles/actions";
import { MAX_INTRO_SECONDS, MAX_INTRO_VIDEO_BYTES, MAX_INTRO_VIDEO_SECONDS } from "@/lib/profile/caps";
import { btnClose, btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";
import { MediaMark } from "@/app/app/profiles/media-mark";
import { SITE_BRAND } from "@/lib/brand";
import { stampVideoFile } from "@/lib/media/stamp-video";
import { MediaBusy, yieldToPaint } from "@/components/media-busy";

type Clip = { id: string; storage_path: string; kind?: string };

function formatVoiceTime(seconds: number) {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

function readableDuration(value: number) {
  return Number.isFinite(value) && value > 0 && value < 1e5 ? value : 0;
}

function PlayGlyph({ playing }: { playing?: boolean }) {
  if (playing) {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="3" y="2" width="3.2" height="12" rx="0.6" />
        <rect x="9.8" y="2" width="3.2" height="12" rx="0.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.2 2.4v11.2L13.4 8 4.2 2.4z" />
    </svg>
  );
}

export function VoicePlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const probingRef = useRef(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    let alive = true;
    setCurrent(0);
    setDuration(0);
    setPlaying(false);
    probingRef.current = false;

    const applyDuration = () => {
      const next = readableDuration(el.duration);
      if (next > 0) setDuration(next);
      return next;
    };

    const finishProbe = () => {
      if (!probingRef.current) return;
      const next = applyDuration();
      if (next <= 0) return;
      probingRef.current = false;
      if (el.paused && el.currentTime > 0) el.currentTime = 0;
    };

    const probeDuration = () => {
      if (applyDuration() > 0 || probingRef.current) return;
      probingRef.current = true;
      el.addEventListener("durationchange", finishProbe);
      el.addEventListener("seeked", finishProbe);
      window.setTimeout(() => {
        finishProbe();
        probingRef.current = false;
      }, 1500);
      try {
        el.currentTime = 1e101;
      } catch {
        probingRef.current = false;
      }
    };

    let frame = 0;
    const tick = () => {
      if (!alive) return;
      if (!probingRef.current) {
        setCurrent(el.currentTime || 0);
        applyDuration();
      }
      if (!el.paused && !el.ended) frame = window.requestAnimationFrame(tick);
    };

    const onPlay = () => {
      setPlaying(true);
      probeDuration();
      frame = window.requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      if (!probingRef.current) setCurrent(el.currentTime || 0);
    };
    const onEnded = () => {
      setPlaying(false);
      const next = applyDuration();
      setCurrent(next || el.currentTime || 0);
    };

    el.addEventListener("loadedmetadata", probeDuration);
    el.addEventListener("durationchange", applyDuration);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    if (el.readyState >= 1) probeDuration();

    return () => {
      alive = false;
      window.cancelAnimationFrame(frame);
      el.removeEventListener("loadedmetadata", probeDuration);
      el.removeEventListener("durationchange", applyDuration);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
    };
  }, [src]);

  const ratio = duration > 0 ? Math.min(1, current / duration) : 0;

  return (
    <div className="voice-player">
      <audio ref={audioRef} src={src} preload="auto" />
      <button
        type="button"
        className="voice-play"
        aria-label={playing ? "Pause" : "Play"}
        onClick={() => {
          const el = audioRef.current;
          if (!el) return;
          if (el.paused) void el.play();
          else el.pause();
        }}
      >
        <PlayGlyph playing={playing} />
      </button>
      <span className="voice-meta">
        <span className="voice-time">
          {formatVoiceTime(current)} / {formatVoiceTime(duration)}
        </span>
        <span className="voice-track" aria-hidden="true">
          <span className="voice-fill" style={{ width: `${ratio * 100}%` }} />
        </span>
        <input
          type="range"
          className="voice-seek"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={duration > 0 ? Math.min(current, duration) : 0}
          aria-label="Voice progress"
          onChange={(e) => {
            const next = Number(e.target.value);
            const el = audioRef.current;
            if (el && Number.isFinite(next)) el.currentTime = next;
            setCurrent(next);
          }}
        />
      </span>
    </div>
  );
}

export function VideoPlayer({ src, autoPlay: _autoPlay = false }: { src: string; autoPlay?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const probingRef = useRef(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    let alive = true;
    setCurrent(0);
    setDuration(0);
    probingRef.current = false;
    el.muted = false;
    el.defaultMuted = false;
    el.volume = 1;

    const applyDuration = () => {
      const next = readableDuration(el.duration);
      if (next > 0) setDuration(next);
      return next;
    };
    const probeDuration = () => {
      if (applyDuration() > 0 || probingRef.current) return;
      probingRef.current = true;
      const finish = () => {
        el.removeEventListener("seeked", finish);
        applyDuration();
        probingRef.current = false;
        if (el.paused) {
          try {
            el.currentTime = 0;
          } catch {
            /* The playhead stays where the browser left it. */
          }
        }
      };
      el.addEventListener("seeked", finish);
      try {
        el.currentTime = 1e101;
      } catch {
        probingRef.current = false;
        el.removeEventListener("seeked", finish);
      }
    };
    let frame = 0;
    const tick = () => {
      if (!alive) return;
      setCurrent(el.currentTime || 0);
      applyDuration();
      if (!el.paused && !el.ended) frame = window.requestAnimationFrame(tick);
    };
    const onPlay = () => {
      setPlaying(true);
      probeDuration();
      frame = window.requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      if (!probingRef.current) setCurrent(el.currentTime || 0);
    };
    const onEnded = () => {
      setPlaying(false);
      setCurrent(applyDuration() || el.currentTime || 0);
    };
    el.addEventListener("loadedmetadata", probeDuration);
    el.addEventListener("durationchange", applyDuration);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    if (el.readyState >= 1) probeDuration();
    return () => {
      alive = false;
      el.pause();
      window.cancelAnimationFrame(frame);
      el.removeEventListener("loadedmetadata", probeDuration);
      el.removeEventListener("durationchange", applyDuration);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
    };
  }, [src]);

  function toggle() {
    const el = videoRef.current;
    if (!el) return;
    el.muted = false;
    el.volume = 1;
    if (el.paused) void el.play();
    else el.pause();
  }

  const ratio = duration > 0 ? Math.min(1, current / duration) : 0;

  return (
    <div className="clip-video">
      <video ref={videoRef} src={src} playsInline preload="metadata" autoPlay={false} muted={false} onClick={toggle} />
      <button type="button" className="clip-video-play" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="clip-video-bar">
        <span className="voice-time">
          {formatVoiceTime(current)} / {formatVoiceTime(duration)}
        </span>
        <span className="voice-meta">
          <span className="voice-track" aria-hidden="true">
            <span className="voice-fill" style={{ width: `${ratio * 100}%` }} />
          </span>
          <input
            type="range"
            className="voice-seek"
            min={0}
            max={duration > 0 ? duration : 1}
            step={0.1}
            value={duration > 0 ? Math.min(current, duration) : 0}
            aria-label="Video progress"
            onChange={(e) => {
              const next = Number(e.target.value);
              const el = videoRef.current;
              if (el && Number.isFinite(next)) el.currentTime = next;
              setCurrent(next);
            }}
          />
        </span>
      </div>
    </div>
  );
}

export function IntroStudio({
  profileId,
  userId,
  video,
  audio,
  hasAbout: _hasAbout = false,
  editable = false,
  offer,
  watermark,
  onStored,
  onCleared,
}: {
  profileId: string;
  userId?: string;
  video: Clip | null;
  audio: Clip | null;
  hasAbout?: boolean;
  editable?: boolean;
  offer?: "video" | "audio";
  watermark?: string;
  onStored?: () => void;
  onCleared?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<"video" | "audio" | null>(null);
  const mounted = useMounted();
  const [clipVideo, setClipVideo] = useState<Clip | null>(video);
  const [clipAudio, setClipAudio] = useState<Clip | null>(audio);
  const [preview, setPreview] = useState<{ kind: "video" | "audio"; url: string } | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const tickRef = useRef<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);


  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  useEffect(() => {
    return () => {
      stopTracks();
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(null);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
      window.removeEventListener("keydown", onKey);
      const restore = () => {
        window.scrollTo(0, y);
        document.documentElement.scrollTop = y;
        document.body.scrollTop = y;
      };
      restore();
      window.requestAnimationFrame(restore);
    };
  }, [open]);
  const supabase = createClient();
  const publicBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/profile-media/`;

  function stopTracks() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  function pickRecorderMime(): string {
    const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
    return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
  }

  function readDuration(file: File, kind: "video" | "audio"): Promise<number | null> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const el = document.createElement(kind);
      el.preload = "metadata";
      let settled = false;
      const finish = (value: number | null) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        el.removeAttribute("src");
        el.load();
        resolve(value);
      };
      const timer = window.setTimeout(() => finish(null), 5000);
      const accept = () => {
        const d = el.duration;
        if (Number.isFinite(d) && d > 0 && d < 1e5) {
          window.clearTimeout(timer);
          finish(d);
          return true;
        }
        return false;
      };
      el.onloadedmetadata = () => {
        if (accept()) return;
        const onSeeked = () => {
          el.removeEventListener("seeked", onSeeked);
          window.clearTimeout(timer);
          const d = el.duration;
          finish(Number.isFinite(d) && d > 0 && d < 1e5 ? d : null);
        };
        el.addEventListener("seeked", onSeeked);
        try {
          el.currentTime = 1e101;
        } catch {
          window.clearTimeout(timer);
          finish(null);
        }
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        finish(null);
      };
      el.src = url;
    });
  }

  function srcFor(kind: "video" | "audio", clip: Clip | null) {
    if (preview?.kind === kind) return preview.url;
    if (clip?.storage_path) return `${publicBase}${clip.storage_path}`;
    return "";
  }

  async function saveFile(kind: "video" | "audio", file: File) {
    if (!editable || !userId) return;
    if (kind === "video" && file.size > MAX_INTRO_VIDEO_BYTES) {
      setError("Please choose a video under 100 MB and shorter than 90 seconds.");
      return;
    }
    setBusy(true);
    setError(null);
    setNote(kind === "audio" ? "Checking your voice note…" : "Checking your video…");
    await yieldToPaint();
    const secondsBefore = await readDuration(file, kind);
    const limit = kind === "video" ? MAX_INTRO_VIDEO_SECONDS : MAX_INTRO_SECONDS;
    if (secondsBefore != null && secondsBefore > limit) {
      setBusy(false);
      setError(kind === "video"
        ? "Please keep the video under 90 seconds."
        : "Please keep the voice note under three minutes.");
      return;
    }
    const previous = kind === "audio" ? clipAudio : clipVideo;
    const stampLine = (watermark ?? "").trim() || SITE_BRAND;
    const onPhone = document.documentElement.dataset.nativeApp === "1";
    setNote(kind === "audio" ? "Uploading your voice note…" : onPhone ? "Uploading your video…" : "Labelling your video…");
    await yieldToPaint();
    const uploadFile =
      kind === "video" && !onPhone ? await stampVideoFile(file, stampLine) : file;
    const localUrl = URL.createObjectURL(uploadFile);
    setPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return { kind, url: localUrl };
    });
    if (kind === "video") setClipVideo({ id: "local", storage_path: "", kind: "video" });
    else setClipAudio({ id: "local", storage_path: "", kind: "audio" });
    try {
      setNote(kind === "audio" ? "Uploading your voice note…" : "Uploading your video…");
      const safeName =
        uploadFile.name.replace(/[^\w.-]+/g, "") || (kind === "audio" ? "voice.webm" : "clip.mp4");
      const path = `${userId}/${profileId}/${kind}-${crypto.randomUUID()}-${safeName}`;
      const [up, seconds] = await Promise.all([
        supabase.storage.from("profile-media").upload(path, uploadFile, {
          upsert: false,
          contentType: uploadFile.type || (kind === "audio" ? "audio/webm" : "video/mp4"),
        }),
        readDuration(uploadFile, kind),
      ]);
      if (seconds && seconds > (kind === "video" ? MAX_INTRO_VIDEO_SECONDS : MAX_INTRO_SECONDS)) {
        await supabase.storage.from("profile-media").remove([path]);
        setError(kind === "video"
          ? "Please keep the video under 90 seconds."
          : "Please keep the voice note under three minutes.");
        if (kind === "video") setClipVideo(video);
        else setClipAudio(audio);
        return;
      }
      if (up.error) {
        setError("This file could not be saved just now.");
        if (kind === "video") setClipVideo(video);
        else setClipAudio(audio);
        return;
      }
      const ins = await supabase
        .from("media")
        .insert({
          profile_id: profileId,
          kind,
          status: "pending",
          storage_path: path,
          is_primary: false,
          byte_size: uploadFile.size,
          duration_seconds: seconds ?? null,
        })
        .select("id, storage_path, kind")
        .maybeSingle();
      if (ins.error || !ins.data) {
        setError("This file could not be stored.");
        if (kind === "video") setClipVideo(video);
        else setClipAudio(audio);
        return;
      }
      const { data: leftovers } = await supabase
        .from("media")
        .select("id, storage_path")
        .eq("profile_id", profileId)
        .eq("kind", kind)
        .neq("id", ins.data.id);
      for (const leftover of leftovers ?? []) {
        if (!leftover?.id) continue;
        const cleared = await removeOwnMedia(profileId, leftover.id, { silent: true });
        if (!cleared.ok) {
          setError(cleared.error || "The new file saved, but an older one could not be cleared.");
        }
      }
      if (
        previous?.id
        && previous.id !== "local"
        && previous.storage_path
        && previous.id !== ins.data.id
        && !(leftovers ?? []).some((row) => row.id === previous.id)
      ) {
        const cleared = await removeOwnMedia(profileId, previous.id, { silent: true });
        if (!cleared.ok) {
          setError(cleared.error || "The new file saved, but the previous one could not be cleared.");
        }
      }
      if (kind === "video") setClipVideo(ins.data);
      else setClipAudio(ins.data);
      await logMemberMediaChange(profileId, kind, previous?.id && previous.id !== "local" ? "replaced" : "added");
      const selected = await saveIntroChoice(profileId, kind);
      if (!selected.ok) {
        setError(selected.error);
      } else {
        onStored?.();
      }
      void refreshProfileCompleteness(profileId);
    } finally {
      setBusy(false);
      setNote(null);
    }
  }

  async function onIntro(kind: "video" | "audio", files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    await saveFile(kind, file);
  }

  async function startRecording() {
    if (!editable || !userId || recording || busy) return;
    setError(null);
    if (!window.isSecureContext) {
      setError("Recording needs a secure page (https or localhost). You can still upload a file.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser cannot record. Please upload a file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickRecorderMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const type = (rec.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type });
        stopTracks();
        if (blob.size < 800) {
          setBusy(false);
          setNote(null);
          setError("Nothing was captured. Please try again, or upload a file.");
          return;
        }
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        void saveFile("audio", new File([blob], `voice.${ext}`, { type }));
      };
      rec.start(250);
      setRecording(true);
      setElapsed(0);
    } catch (err) {
      stopTracks();
      const name = err instanceof DOMException ? err.name : "";
      const native = document.documentElement.getAttribute("data-native-app") != null;
      if (name === "NotFoundError") {
        setError("No microphone was found. Please connect one, or upload a file.");
      } else if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError(
          native
            ? "Allow Microphone for Marriage Connect in the phone prompt or in Settings → Apps → Permissions, then tap Record again. You can also upload a file."
            : "Please allow the microphone in the browser address bar, then try Record again. You can also upload a file.",
        );
      } else {
        setError(
          native
            ? "The microphone could not be used in the app. Allow Microphone in Settings, or upload a file."
            : "The microphone could not be used. Please allow access, or upload a file.",
        );
      }
    }
  }

  function stopRecording() {
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    const rec = recRef.current;
    setRecording(false);
    setBusy(true);
    setNote("Saving your voice note…");
    if (rec && rec.state !== "inactive") rec.stop();
    recRef.current = null;
  }

  useEffect(() => {
    if (!recording) {
      if (tickRef.current) window.clearInterval(tickRef.current);
      tickRef.current = null;
      return;
    }
    tickRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, [recording]);

  const stopAtLimit = useEffectEvent(() => stopRecording());
  useEffect(() => {
    if (!recording) return;
    const limit = window.setTimeout(stopAtLimit, MAX_INTRO_SECONDS * 1000);
    return () => window.clearTimeout(limit);
  }, [recording]);

  async function remove(item: Clip) {
    if (!editable || busy) return;
    setBusy(true);
    setError(null);
    if (item.id !== "local" && item.storage_path) {
      const result = await removeOwnMedia(profileId, item.id);
      if (!result.ok) {
        setError(result.error);
        setBusy(false);
        return;
      }
    }
    if (item.kind === "audio" || offer === "audio") setClipAudio(null);
    else setClipVideo(null);
    setPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    onCleared?.();
    void refreshProfileCompleteness(profileId);
    setBusy(false);
  }

  const showVideo = (!offer || offer === "video") && (editable || Boolean(clipVideo));
  const showAudio = (!offer || offer === "audio") && (editable || Boolean(clipAudio));
  const videoSrc = srcFor("video", clipVideo);
  const audioSrc = srcFor("audio", clipAudio);
  if (!showVideo && !showAudio) return null;

  return (
    <div className="album-intros">
      <MediaBusy label={busy ? note || "Please wait…" : null} />
      {note ? (
        <p className="media-progress" role="status">
          {note}
        </p>
      ) : null}
      {showVideo ? (
      <div className={`${cardClass} album-video`}>
        <p className="album-kicker">Video</p>
        {clipVideo ? (
          <div className="media-preview">
            <VideoPlayer src={videoSrc} />
            <MediaMark line={watermark} />
            {busy ? <p className="album-kicker">Saving…</p> : null}
          </div>
        ) : editable ? (
          <label className="media-preview media-preview-empty album-add">
            <p>{busy ? "Saving…" : "No video yet"}</p>
            <span>Up to 90 seconds and 100 MB</span>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="sr-only"
              disabled={busy}
              onChange={(e) => onIntro("video", e.target.files)}
            />
          </label>
        ) : (
          <div className="media-preview media-preview-empty">
            <p>No video yet</p>
          </div>
        )}
        <div className="media-preview-actions">
          {clipVideo ? (
            <button type="button" className={btnGhost} onClick={() => setOpen("video")}>
              View full
            </button>
          ) : null}
          {editable && clipVideo ? (
            <>
              <label className={`${btnGhost} album-tool-file`}>
                Replace video
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => onIntro("video", e.target.files)}
                />
              </label>
              <button type="button" className={btnGhost} disabled={busy} onClick={() => remove(clipVideo)}>
                Remove video
              </button>
            </>
          ) : null}
        </div>
      </div>
      ) : null}
      {showAudio ? (
      <div className={`${cardClass} voice-strip`}>
        <p className="album-kicker">Voice</p>
        {clipAudio ? (
          <div className="voice-row">
            <VoicePlayer src={audioSrc} />
            {editable ? (
              <>
                <label className={`${btnGhost} album-tool-file`}>
                  Replace
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp4,audio/wav,audio/webm,audio/ogg,.m4a,.mp3,.wav,.webm"
                    className="sr-only"
                    disabled={busy || recording}
                    onChange={(e) => onIntro("audio", e.target.files)}
                  />
                </label>
                <button type="button" className={btnGhost} disabled={busy || recording} onClick={() => remove(clipAudio)}>
                  Remove
                </button>
              </>
            ) : null}
          </div>
        ) : editable ? (
          <div className="voice-row">
            {recording ? (
              <>
                <p className="font-[family-name:var(--font-display)] text-lg text-[var(--ink)] tabular-nums">
                  {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
                </p>
                <button type="button" className={btnPrimary} disabled={busy} onClick={stopRecording}>
                  Stop and save
                </button>
              </>
            ) : (
              <>
                <div className="voice-player voice-player-empty">
                  <span className="voice-play"><PlayGlyph /></span>
                  <span className="voice-time">0:00</span>
                  <input type="range" className="voice-seek" min={0} max={1} value={0} disabled aria-hidden />
                  <span className="voice-time">0:00</span>
                </div>
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => void startRecording()}>
                  Record
                </button>
                <label className="voice-upload">
                  Upload
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp4,audio/wav,audio/webm,audio/ogg,.m4a,.mp3,.wav,.webm"
                    disabled={busy || recording}
                    onChange={(e) => onIntro("audio", e.target.files)}
                  />
                </label>
              </>
            )}
          </div>
        ) : (
          <div className="voice-row">
            <div className="voice-player voice-player-empty">
              <span className="voice-play"><PlayGlyph /></span>
              <span className="voice-time">0:00</span>
              <input type="range" className="voice-seek" min={0} max={1} value={0} disabled aria-label="Voice progress" />
              <span className="voice-time">0:00</span>
            </div>
          </div>
        )}
      </div>
      ) : null}
      {error ? <p className="album-media-error">{error}</p> : null}
      {mounted && open === "video" && clipVideo
        ? createPortal(
            <div className="media-lightbox" role="dialog" aria-modal="true" aria-label="Video">
              <button type="button" className={`media-lightbox-close ${btnClose}`} onClick={() => setOpen(null)}>
                Close
              </button>
              <div className="media-lightbox-stage">
                <div className="media-lightbox-frame">
                  <VideoPlayer src={videoSrc} autoPlay />
                  <MediaMark line={watermark} />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {null}
    </div>
  );
}
