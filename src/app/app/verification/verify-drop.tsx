"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EVIDENCE_MAX_FILES, evidenceFileProblem } from "@/lib/verification/evidence-rules";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.pdf,.heic,.heif";

const PROBLEM: Record<string, string> = {
  size: "That file is over 5 MB. Choose a smaller PDF or photo.",
  type: "Use a PDF, JPG, PNG or HEIC photo. Other files are not accepted.",
  missing: "That file is empty. Choose the document again.",
  limit: "Three documents are already on this request.",
  storage: "The upload did not finish. Choose the file again.",
  auth: "Please sign in again.",
  closed: "This request is already decided.",
};

export function VerifyDrop({ caseId, uploaded }: { caseId: string; uploaded: number }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tone, setTone] = useState<"warn" | "ok">("warn");
  const full = uploaded >= EVIDENCE_MAX_FILES;

  function choose(file: File | null) {
    if (!file || progress !== null) return;
    const problem = evidenceFileProblem(file);
    if (problem) {
      setTone("warn");
      setNote(PROBLEM[problem]);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setNote(null);
    setProgress(0);
    const body = new FormData();
    body.set("case_id", caseId);
    body.set("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/app/verification/upload");
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      let code = "storage";
      try {
        code = String(JSON.parse(xhr.responseText).code ?? "storage");
      } catch {
        code = xhr.status >= 200 && xhr.status < 300 ? "ok" : "storage";
      }
      if (xhr.status >= 200 && xhr.status < 300 && code === "ok") {
        setProgress(100);
        setTone("ok");
        setNote("Document received. Our team will review it within 3 working days.");
        router.refresh();
      } else {
        setProgress(null);
        setTone("warn");
        setNote(PROBLEM[code] ?? PROBLEM.storage);
      }
      if (inputRef.current) inputRef.current.value = "";
      window.setTimeout(() => setProgress(null), 700);
    };
    xhr.onerror = () => {
      setProgress(null);
      setTone("warn");
      setNote(PROBLEM.storage);
    };
    xhr.send(body);
  }

  return (
    <div className="verify-drop">
      <p className="verify-drop-lead">
        {full
          ? `All ${EVIDENCE_MAX_FILES} documents are in.`
          : uploaded
            ? `${uploaded} of ${EVIDENCE_MAX_FILES} documents in. Choose another to add it.`
            : "Choose a PDF, JPG, PNG or HEIC photo. It uploads as soon as you choose it. Max 5 MB."}
      </p>
      {full ? null : (
        <label className={`verify-drop-well${progress !== null ? " is-busy" : ""}`}>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            disabled={progress !== null}
            onChange={(event) => choose(event.target.files?.[0] ?? null)}
          />
          <span>{progress !== null ? "Sending your document" : "Choose document"}</span>
        </label>
      )}
      {progress !== null ? (
        <div className="verify-drop-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {note ? (
        <p className={`verify-note${tone === "ok" ? " is-ok" : ""}`} role="alert">
          {note}
        </p>
      ) : null}
    </div>
  );
}
