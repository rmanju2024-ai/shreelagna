"use client";

import { useState } from "react";
import { checkMobileAvailable, sendMobileOtp, verifyMobileOtp } from "@/app/app/profiles/otp-actions";
import { indiaMobileInput, indiaMobileMessage } from "@/lib/notify/phone";
import { btnGhost, inputClass } from "@/lib/ui/classes";

export function VerifyFlag({
  on,
  label,
  tone = "gold",
}: {
  on: boolean;
  label: string;
  tone?: "whatsapp" | "gold";
}) {
  return (
    <span className={`verify-flag verify-flag-${tone}${on ? " is-on" : " is-off"}`}>
      <span className="verify-flag-mark" aria-hidden>
        {on ? "✓" : "•"}
      </span>
      {on ? label : `Not ${label.toLowerCase()}`}
    </span>
  );
}

export function MobileOtpField({
  profileId,
  defaultMobile,
  verified,
  staffView = false,
  embed = false,
  onVerified,
}: {
  profileId?: string;
  defaultMobile: string;
  verified: boolean;
  staffView?: boolean;
  embed?: boolean;
  onVerified?: () => void;
}) {
  const savedMobile = String(defaultMobile ?? "");
  const [mobile, setMobile] = useState(indiaMobileInput(savedMobile));
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [ok, setOk] = useState(verified);
  const sameAsSaved = mobile.replace(/\D/g, "") === savedMobile.replace(/\D/g, "");
  const showVerified = ok && sameAsSaved;
  const mobileError = indiaMobileMessage(mobile, { required: false });

  async function send() {
    setBusy("send");
    setNote("");
    const result = await sendMobileOtp(profileId, mobile);
    setBusy(null);
    if (!result.ok) {
      setNote(result.error);
      return;
    }
    setSent(true);
    setOk(false);
    setPreview(result.preview ?? null);
    setNote(
      result.preview
        ? "WhatsApp is not live yet. Use this code to test Confirm."
        : "Code sent on WhatsApp.",
    );
  }

  async function verify() {
    setBusy("verify");
    setNote("");
    const result = await verifyMobileOtp(profileId, mobile, code);
    setBusy(null);
    if (!result.ok) {
      setNote(result.error);
      return;
    }
    setOk(true);
    setSent(false);
    setCode("");
    setPreview(null);
    setNote("Mobile confirmed on WhatsApp.");
    onVerified?.();
  }

  return (
    <>
      {embed ? null : (
        <input
          name="subject_mobile"
          required
          inputMode="numeric"
          minLength={10}
          maxLength={12}
          pattern="[6-9][0-9]{9}"
          title="10-digit Indian mobile starting with 6, 7, 8 or 9"
          placeholder="10-digit mobile as on WhatsApp"
          value={mobile}
          onChange={(e) => {
            setMobile(indiaMobileInput(e.target.value));
            setOk(false);
            setSent(false);
            setNote("");
          }}
          onBlur={async () => {
            if (staffView || mobile.replace(/\D/g, "").length < 10) return;
            const result = await checkMobileAvailable(mobile, profileId);
            if (!result.ok) setNote(result.error);
          }}
          className={inputClass}
        />
      )}
      {mobileError ? (
        <p className="otp-hint" role="status">
          {mobileError}
        </p>
      ) : null}
      {staffView ? (
        <p className="otp-hint">The member confirms this number on WhatsApp after they sign in.</p>
      ) : (
        <>
          {showVerified ? <VerifyFlag on tone="whatsapp" label="WhatsApp verified" /> : null}
          <div className="otp-row">
            <button type="button" className={btnGhost} disabled={busy !== null || mobile.replace(/\D/g, "").length < 10} onClick={send}>
              {busy === "send"
                ? "Sending…"
                : showVerified
                  ? "Send WhatsApp code again"
                  : "Send WhatsApp code"}
            </button>
            {sent ? (
              <>
                <input
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  placeholder="6-digit code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className={inputClass}
                  autoComplete="one-time-code"
                />
                <button type="button" className={btnGhost} disabled={busy !== null || code.replace(/\D/g, "").length !== 6} onClick={verify}>
                  {busy === "verify" ? "Checking…" : "Confirm"}
                </button>
              </>
            ) : null}
          </div>
        </>
      )}
      {preview ? <p className="otp-hint">Code {preview}</p> : null}
      {note ? <p className={showVerified || note.includes("confirmed") ? "otp-ok" : "otp-hint"}>{note}</p> : null}
    </>
  );
}
