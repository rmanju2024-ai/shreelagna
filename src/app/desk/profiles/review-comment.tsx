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
  { label: "Profile looks good", text: "Your profile looks very good. Please sign in regularly and respond to interested profiles." },
  { label: "Keep in touch", text: "Your profile is ready. Please sign in often and reply when someone shows interest." },
  { label: "Well prepared", text: "This is a well prepared profile. Please stay active and talk with profiles that interest you." },
  { label: "Plan ending", text: "Your plan is about to end. Please renew it so you can stay in touch with interested profiles." },
  { label: "Your own photograph", text: "Please use a clear photograph of yourself, not a group photo." },
  { label: "Clear video", text: "Please upload a short, clear video of yourself." },
  { label: "Clear voice note", text: "Please record a short, clear voice note." },
  { label: "Check date of birth", text: "Please check your date of birth and age." },
  { label: "Add your city", text: "Please add the city you live in." },
  { label: "Add family details", text: "Please add a few family details." },
  { label: "Check the name", text: "Please check that the name matches your details." },
  { label: "Remove a link", text: "Please remove website links from the profile text." },
  { label: "Kept on hold", text: "We have kept this profile on hold. Please update the details mentioned here." },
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
