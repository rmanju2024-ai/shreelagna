/** Progress index for Request → Upload → Review → Decision (0–3), or null when withdrawn. */
export function verificationStep(status: string, files: number | null): number | null {
  if (status === "withdrawn") return null;
  if (status === "approved" || status === "rejected" || status === "expired") return 3;
  if (status === "in_review") return 2;
  // requested / appealed stay on Upload until at least one document is in
  if (status === "requested" || status === "appealed") return files ? 2 : 1;
  return files ? 2 : 1;
}

/** Member still needs to add a document on this open case. */
export function verificationNeedsUpload(status: string, files: number | null): boolean {
  // Keep the picker while still in requested (more pages allowed until desk move).
  if (status === "requested") return true;
  if (status === "appealed") return !files;
  // Recover if status moved to review but no document is listed yet.
  if (status === "in_review") return !files;
  return false;
}

/** Case is waiting on desk review (document already received). */
export function verificationAwaitingDecision(status: string, files: number | null): boolean {
  if (status === "in_review" || status === "appealed" || status === "requested") {
    return Boolean(files);
  }
  return false;
}
