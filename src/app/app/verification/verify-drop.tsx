"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EVIDENCE_MAX_FILES, UPLOAD_NOTES, evidenceFileProblem } from "@/lib/verification/evidence-rules";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.pdf,.heic,.heif";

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
      setNote(UPLOAD_NOTES[problem]);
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
    xhr.timeout = 60_000;
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      let code = "storage";
      try {
        code = String(JSON.parse(xhr.responseText).code ?? "storage");
      } catch {
        if (xhr.status === 413) code = "size";
        else if (xhr.status === 401) code = "auth";
        else if (xhr.status === 408 || xhr.status === 504) code = "network";
        else code = xhr.status >= 200 && xhr.status < 300 ? "ok" : "storage";
      }
      if (xhr.status >= 200 && xhr.status < 300 && code === "ok") {
        setProgress(100);
        setTone("ok");
        setNote(UPLOAD_NOTES.ok);
        router.refresh();
      } else {
        setProgress(null);
        setTone("warn");
        setNote(UPLOAD_NOTES[code] ?? UPLOAD_NOTES.storage);
      }
      if (inputRef.current) inputRef.current.value = "";
      window.setTimeout(() => setProgress(null), 700);
    };
    const fail = (code: string) => {
      setProgress(null);
      setTone("warn");
      setNote(UPLOAD_NOTES[code] ?? UPLOAD_NOTES.network);
      if (inputRef.current) inputRef.current.value = "";
    };
    xhr.onerror = () => fail("network");
    xhr.ontimeout = () => fail("network");
    xhr.send(body);
  }

  return (
    <div className="verify-drop">
      <p className="verify-drop-lead">
        {full
          ? `All ${EVIDENCE_MAX_FILES} documents are in.`
          : uploaded
            ? `${uploaded} of ${EVIDENCE_MAX_FILES} documents in. Choose another to add it.`
            : "Choose a PDF, JPG, PNG, or HEIC photo. It uploads as soon as you choose it. Keep it under 4.5 MB."}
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
