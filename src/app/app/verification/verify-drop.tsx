"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  EVIDENCE_MAX_FILES,
  EVIDENCE_PICK_HINT,
  UPLOAD_NOTES,
  evidenceFileProblem,
  evidenceFileReadable,
} from "@/lib/verification/evidence-rules";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.pdf,.heic,.heif";

export function VerifyDrop({ caseId, uploaded }: { caseId: string; uploaded: number | null }) {
  const router = useRouter();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const request = useRef<XMLHttpRequest | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(0);
  const count = Math.max(uploaded ?? 0, confirmed);
  const full = count >= EVIDENCE_MAX_FILES;

  useEffect(() => () => request.current?.abort(), []);

  function finish(result: string) {
    request.current = null;
    setProgress(null);
    setCode(Object.hasOwn(UPLOAD_NOTES, result) ? result : "storage");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function choose(file: File | null) {
    if (!file || request.current || full) return;
    const problem = evidenceFileProblem(file);
    if (problem) {
      finish(problem);
      return;
    }
    // Drive / cloud shortcuts often look selected but have no local bytes yet.
    setCode(null);
    setProgress(0);
    const readable = await evidenceFileReadable(file);
    if (!readable) {
      finish("cloud");
      return;
    }
    const body = new FormData();
    body.set("case_id", caseId);
    body.set("file", file);
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    xhr.open("POST", "/app/verification/upload");
    xhr.timeout = 60_000;
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      let result: string;
      try {
        result = String(JSON.parse(xhr.responseText).code ?? "storage");
      } catch {
        result = xhr.status === 413 ? "size" : xhr.status === 401 ? "auth"
          : xhr.status === 408 || xhr.status === 504 ? "network" : "storage";
      }
      if (result === "ok" && (xhr.status < 200 || xhr.status >= 300)) result = "storage";
      if (result === "ok") setConfirmed(count + 1);
      finish(result);
      if (["ok", "closed", "limit", "network", "cloud"].includes(result)) router.refresh();
    };
    const disconnected = () => {
      // Phone pickers often surface Drive read failures as a generic network abort.
      finish("network");
      router.refresh();
    };
    xhr.onerror = disconnected;
    xhr.ontimeout = disconnected;
    xhr.send(body);
  }

  return (
    <div className="verify-drop">
      <p className="verify-drop-lead" id={helpId}>
        {full
          ? `All ${EVIDENCE_MAX_FILES} documents are in.`
          : uploaded === null
            ? "We couldn’t check how many documents are on this request. You can still choose a document."
            : count > 0
              ? `${count} of ${EVIDENCE_MAX_FILES} documents in. Choose another to add it.`
              : null}
        {!full ? ` ${EVIDENCE_PICK_HINT}` : null}
      </p>
      {full ? null : (
        <label className={`verify-drop-well focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#7a1f2b]${progress !== null ? " is-busy" : ""}`}>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            aria-describedby={helpId}
            disabled={progress !== null}
            onChange={(event) => {
              void choose(event.target.files?.[0] ?? null);
            }}
          />
          <span>{progress !== null ? "Sending your document" : "Choose document"}</span>
        </label>
      )}
      {progress !== null ? (
        <div className="verify-drop-bar" role="progressbar" aria-label="Document upload" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {code ? (
        <p className={`verify-note${code === "ok" ? " is-ok" : ""}`} role={code === "ok" ? "status" : "alert"}>
          {UPLOAD_NOTES[code]}
        </p>
      ) : null}
    </div>
  );
}
