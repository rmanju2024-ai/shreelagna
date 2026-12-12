"use client";

type CaptureVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

function pickRecorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const options = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  return options.find((type) => MediaRecorder.isTypeSupported(type));
}

function paintLabel(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
) {
  const short = Math.min(width, height);
  const size = Math.max(22, Math.round(short * 0.048));
  const step = Math.round(short * 0.28);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-32 * Math.PI) / 180);
  ctx.font = `700 ${size}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(2, Math.round(size * 0.1));
  ctx.strokeStyle = "rgba(63, 14, 13, 0.42)";
  ctx.fillStyle = "rgba(255, 247, 234, 0.78)";
  ctx.shadowColor = "rgba(20, 8, 6, 0.22)";
  ctx.shadowBlur = Math.max(3, Math.round(size * 0.16));
  for (const y of [-step, 0, step]) {
    ctx.strokeText(label, 0, y);
    ctx.fillText(label, 0, y);
  }
  ctx.restore();
}

function videoCaptureStream(video: HTMLVideoElement): MediaStream | null {
  const node = video as CaptureVideo;
  if (typeof node.captureStream === "function") return node.captureStream();
  if (typeof node.mozCaptureStream === "function") return node.mozCaptureStream();
  return null;
}

/**
 * Burn a diagonal label into an intro video (client-side).
 * Falls back to the original file if the browser cannot re-encode.
 */
export async function stampVideoFile(file: File, line: string): Promise<File> {
  const label = line.trim();
  if (!label || !file.type.startsWith("video/")) return file;
  if (typeof document === "undefined" || typeof MediaRecorder === "undefined") return file;

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = url;
    video.playsInline = true;
    video.muted = false;
    video.volume = 1;
    video.preload = "auto";
    video.crossOrigin = "anonymous";

  try {
    await new Promise<void>((resolve, reject) => {
      const ok = () => resolve();
      const fail = () => reject(new Error("video load failed"));
      video.addEventListener("loadeddata", ok, { once: true });
      video.addEventListener("error", fail, { once: true });
    });

    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    if (!width || !height) return file;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") return file;
    const draw = ctx;

    const canvasStream = canvas.captureStream(25);
    await video.play();
    const capture = videoCaptureStream(video);
    const audioTracks = capture?.getAudioTracks() ?? [];
    if (!audioTracks.length) return file;
    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const mime = pickRecorderMime();
    const chunks: Blob[] = [];
    const recorder = mime
      ? new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: 2_500_000 })
      : new MediaRecorder(combined, { videoBitsPerSecond: 2_500_000 });

    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error("recorder failed"));
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: recorder.mimeType || mime || "video/webm" }));
      };
    });

    function frame() {
      if (video.readyState >= 2) {
        draw.drawImage(video, 0, 0, width, height);
        paintLabel(draw, width, height, label);
      }
    }

    recorder.start(250);

    await new Promise<void>((resolve) => {
      let raf = 0;
      const tick = () => {
        frame();
        if (video.ended || video.paused) {
          resolve();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      video.addEventListener(
        "ended",
        () => {
          cancelAnimationFrame(raf);
          frame();
          resolve();
        },
        { once: true },
      );
      tick();
    });

    if (recorder.state !== "inactive") recorder.stop();
    canvasStream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
    capture?.getTracks().forEach((track: MediaStreamTrack) => track.stop());

    const blob = await finished;
    if (!blob.size) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "intro";
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    return new File([blob], `${base}.${ext}`, {
      type: blob.type || (ext === "mp4" ? "video/mp4" : "video/webm"),
    });
  } catch {
    return file;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
