import { describe, expect, it } from "vitest";
import { EVIDENCE_RETENTION_DAYS, EVIDENCE_RETENTION_NOTICE } from "./copy";
import { evidenceDeleteAfter, evidenceExtension } from "./evidence";
import {
  EVIDENCE_PICK_HINT,
  UPLOAD_NOTES,
  evidenceFileProblem,
  evidenceFileReadable,
} from "./evidence-rules";

describe("verification evidence retention", () => {
  it("deletes files as soon as review is complete", () => {
    expect(EVIDENCE_RETENTION_DAYS).toBe(0);
    const from = new Date("2026-10-06T12:00:00.000Z");
    expect(evidenceDeleteAfter(from)).toBe("2026-10-06T12:00:00.000Z");
    expect(EVIDENCE_RETENTION_NOTICE).toBe(
      "Documents are removed after review. Only the result stays.",
    );
  });

  it("accepts a phone photo when the browser sends no type", () => {
    expect(evidenceExtension({ type: "", name: "IMG_2048.HEIC" })).toBe("heic");
    expect(evidenceExtension({ type: "image/jpg", name: "scan.jpg" })).toBe("jpg");
    expect(evidenceExtension({ type: "image/jpeg", name: "scan.jpg" })).toBe("jpg");
    expect(evidenceExtension({ type: "application/octet-stream", name: "notes.txt" })).toBeNull();
  });
});

describe("cloud / Drive picks", () => {
  it("treats an empty size as a cloud stub, not a generic missing file", () => {
    expect(evidenceFileProblem({ name: "aadhaar.pdf", size: 0 })).toBe("cloud");
    expect(UPLOAD_NOTES.cloud).toMatch(/Google Drive/i);
    expect(EVIDENCE_PICK_HINT).toMatch(/Google Drive/i);
  });

  it("rejects unreadable cloud blobs before upload", async () => {
    expect(await evidenceFileReadable(new Blob([]))).toBe(false);
    expect(await evidenceFileReadable(new Blob(["ID scan"]))).toBe(true);
  });
});
