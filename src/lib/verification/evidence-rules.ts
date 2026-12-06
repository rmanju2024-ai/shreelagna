/** Stay under the host request limit so a large photo fails here, with a clear note, instead of a blank rejection. */
export const EVIDENCE_MAX_BYTES = Math.floor(4.5 * 1024 * 1024);
export const EVIDENCE_MAX_FILES = 3;

export const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** Phone cameras often send an empty type or image/jpg. The file name is the fallback. */
export function evidenceExtension(file: { type?: string; name?: string }): string | null {
  const type = String(file.type ?? "").toLowerCase();
  if (Object.hasOwn(EVIDENCE_TYPES, type)) return EVIDENCE_TYPES[type];
  const ext = String(file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpeg" || ext === "jpg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "pdf") return "pdf";
  if (ext === "heic") return "heic";
  if (ext === "heif") return "heif";
  return null;
}

export const UPLOAD_NOTES: Record<string, string> = {
  ok: "Document received. Our team will review it within 3 working days.",
  size: "That file is over 4.5 MB. Save a smaller photo or PDF, then choose it again.",
  type: "Use a PDF, JPG, PNG, or HEIC photo. Word files and other formats are not accepted.",
  missing: "Choose a non-empty document and try again.",
  cloud:
    "That file is not on this phone yet (often Google Drive or another cloud folder). Open Drive, download or “Make available offline”, then choose the saved copy from Downloads or Files — not the cloud shortcut.",
  limit: "Three documents are already on this request. That is the maximum.",
  closed: "This request is no longer open, so another file cannot be added.",
  auth: "Your sign-in has expired. Sign in again, then choose the file.",
  network:
    "We couldn’t confirm the upload. If the document lives in Google Drive, download it to the phone first, then choose the local copy. Otherwise check your connection and try again.",
  again: "That file was already received. Choose a different page or photo if you still need to add one.",
  unavailable: "The document store is not ready just now. Wait a minute and choose the file again.",
  storage:
    "The upload did not finish. If this file is only in Google Drive, save it on the phone first. Otherwise choose a smaller JPG or PDF and try again.",
};

export const EVIDENCE_PICK_HINT =
  "Choose a PDF, JPG, PNG, or HEIC up to 4.5 MB that is saved on this phone. Google Drive files must be downloaded (or made available offline) before you pick them.";

export function storageFailureCode(message: string): keyof typeof UPLOAD_NOTES {
  const text = message.toLowerCase();
  if (text.includes("mime") || text.includes("content type") || text.includes("not supported")) return "type";
  if (text.includes("too large") || text.includes("payload") || text.includes("entity") || text.includes("maximum")) return "size";
  if (text.includes("already exists") || text.includes("duplicate")) return "again";
  if (text.includes("bucket") || text.includes("not found") || text.includes("service")) return "unavailable";
  return "storage";
}

export function evidenceFileProblem(file: { type?: string; name?: string; size: number }): "type" | "size" | "cloud" | "missing" | null {
  // Size 0 is the usual Google Drive / cloud stub on phones — not a real local file yet.
  if (!file.size) return "cloud";
  if (!evidenceExtension(file)) return "type";
  if (file.size > EVIDENCE_MAX_BYTES) return "size";
  return null;
}

/** Cloud picks can report a size but still fail when the phone has not downloaded the bytes. */
export async function evidenceFileReadable(file: Blob): Promise<boolean> {
  try {
    const buf = await file.slice(0, 64).arrayBuffer();
    return buf.byteLength > 0;
  } catch {
    return false;
  }
}
