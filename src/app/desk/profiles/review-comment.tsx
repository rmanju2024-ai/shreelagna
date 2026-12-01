"use client";

import { useState } from "react";

const TEMPLATES: { label: string; text: string }[] = [
  { label: "Clear photograph", text: "Please upload a clear photograph of your face." },
  { label: "New photograph", text: "This photograph was not accepted. Please upload another." },
  { label: "Confirm mobile", text: "Please confirm your mobile number." },
  { label: "Write introduction", text: "Please write a short introduction about yourself." },
  { label: "Remove contact details", text: "Please remove your phone number and email from the profile text." },
  { label: "Finish details", text: "A few required details are still open. Please finish them." },
  { label: "Accepted", text: "Your profile is in good shape. We have accepted it." },
];

export function ReviewComment({ inputClass }: { inputClass: string }) {
  const [text, setText] = useState("");
  return (
    <>
      <select
        className={`${inputClass} desk-comment-template`}
        aria-label="Comment template"
        defaultValue=""
        onChange={(event) => {
          const next = event.target.value;
          if (next) setText(next);
          event.target.value = "";
        }}
      >
        <option value="">Use a comment</option>
        {TEMPLATES.map((item) => (
          <option key={item.label} value={item.text}>
            {item.label}
          </option>
        ))}
      </select>
      <textarea
        name="review_comment"
        rows={2}
        maxLength={500}
        placeholder="Comment for the member"
        className={inputClass}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </>
  );
}
