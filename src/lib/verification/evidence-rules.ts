export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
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
  if (EVIDENCE_TYPES[type]) return EVIDENCE_TYPES[type];
  const ext = String(file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpeg" || ext === "jpg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "pdf") return "pdf";
  if (ext === "heic") return "heic";
  if (ext === "heif") return "heif";
  return null;
}

export function evidenceFileProblem(file: { type?: string; name?: string; size: number }): "type" | "size" | "missing" | null {
  if (!file.size) return "missing";
  if (!evidenceExtension(file)) return "type";
  if (file.size > EVIDENCE_MAX_BYTES) return "size";
  return null;
}
