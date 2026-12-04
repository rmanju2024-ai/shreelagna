import { describe, expect, it } from "vitest";
import { EVIDENCE_RETENTION_DAYS, EVIDENCE_RETENTION_NOTICE } from "./copy";
import { evidenceDeleteAfter, evidenceExtension } from "./evidence";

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
