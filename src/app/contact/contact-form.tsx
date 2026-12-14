"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { submitContact } from "./actions";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/desk/contact-topics";
import { btnPrimary, inputClass } from "@/lib/ui/classes";
import type { ContactField } from "@/lib/validation/contact";

export function ContactForm({
  signedIn,
  topic = "general",
  defaults,
  profileLabel,
}: {
  signedIn: boolean;
  topic?: ContactTopic;
  defaults?: { name?: string; email?: string };
  /** Working profile shown as context — not editable here; stamped on send. */
  profileLabel?: string | null;
}) {
  const [state, action, pending] = useActionState(submitContact, null);
  const [values, setValues] = useState<Record<ContactField, string>>({
    name: defaults?.name ?? "",
    email: defaults?.email ?? "",
    mobile: "",
    city: "",
    enquiry_type: topic,
    message: "",
  });
  const errors = state?.ok === false ? state.fields : undefined;
  const field = (name: ContactField) => ({
    name, value: values[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const { value } = event.currentTarget;
      setValues((draft) => ({ ...draft, [name]: value }));
    },
    "aria-invalid": errors?.[name] ? true : undefined,
    "aria-describedby": errors?.[name] ? `help-error-${name}` : undefined,
    className: inputClass,
  });
  const errorFor = (name: ContactField) =>
    errors?.[name] ? <small id={`help-error-${name}`} className="help-field-error">{errors[name]}</small> : null;

  return (
    <div>
      <div role="status" aria-live="polite">
        {state?.ok ? (
          <p className="help-genz-success">
            Message received.{" "}
            {state.tracked
              ? <>Track it under <Link href="/app/help?tab=requests" className="underline">Your requests</Link>.</>
              : "Staff can reply using the contact details you provided. Guest messages don’t appear in Your requests."}
          </p>
        ) : null}
      </div>
      {state?.ok ? null : (
        <form action={action} className="help-genz-form" aria-busy={pending}>
          {!signedIn ? (
            <p className="help-genz-privacy">
              Leave an email address or mobile number for a reply, or <Link className="underline" href="/login?next=%2Fabout%3Ftab%3Dhelp">sign in</Link> to track your request.
            </p>
          ) : profileLabel ? (
            <p className="help-genz-privacy">
              This request is linked to your working profile: <strong>{profileLabel}</strong>.
            </p>
          ) : null}
          <div role="alert" className={state?.ok === false ? "help-genz-error" : "help-form-empty-alert"}>
            {state?.ok === false ? state.error : null}
          </div>
          <label className="block">
            <span>Your name <i>Required</i></span>
            <input {...field("name")} required minLength={2} maxLength={80} autoComplete="name" />
            {errorFor("name")}
          </label>
          <label className="block">
            <span>Email <i>{signedIn ? "Optional" : "Or mobile"}</i></span>
            <input {...field("email")} type="email" maxLength={120} autoComplete="email" />
            {errorFor("email")}
          </label>
          <label className="block">
            <span>Mobile <i>{signedIn ? "Optional" : "Or email"}</i></span>
            <input {...field("mobile")} type="tel" maxLength={25} autoComplete="tel" />
            {errorFor("mobile")}
          </label>
          <label className="block">
            <span>City <i>Optional</i></span>
            <input {...field("city")} maxLength={80} autoComplete="address-level2" />
            {errorFor("city")}
          </label>
          <label className="block">
            <span>What do you need?</span>
            <select {...field("enquiry_type")}>
              {Object.entries(CONTACT_TOPICS).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
            </select>
            {errorFor("enquiry_type")}
          </label>
          <label className="block">
            <span>Tell us more <i>Required</i></span>
            <textarea {...field("message")} required minLength={10} maxLength={2000} rows={5} aria-describedby={errors?.message ? "help-error-message help-private-note" : "help-private-note"} />
            {errorFor("message")}
          </label>
          <div className="hidden" aria-hidden>
            <input name="company" tabIndex={-1} autoComplete="off" />
          </div>
          <p className="help-genz-privacy" id="help-private-note">
            Leave out OTPs, passwords, bank details and identity documents.
          </p>
          <button type="submit" disabled={pending} className={btnPrimary}>
            {pending ? "Sending…" : "Send request"}
          </button>
        </form>
      )}
    </div>
  );
}
