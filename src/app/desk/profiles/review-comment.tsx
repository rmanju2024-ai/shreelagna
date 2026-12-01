"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !buttonRef.current) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      setBox({ top: rect.bottom + 6, left: rect.left, width: Math.max(rect.width, 360) });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <>
      <div className="desk-comment-pick">
        <button
          ref={buttonRef}
          type="button"
          className={`${inputClass} desk-comment-template`}
          aria-expanded={open}
          aria-label="Comment template"
          onClick={() => setOpen((value) => !value)}
        >
          Use a comment
        </button>
        {open && box
          ? createPortal(
              <div
                className="desk-comment-menu"
                role="listbox"
                aria-label="Comment templates"
                style={{ top: box.top, left: box.left, width: box.width }}
              >
                {TEMPLATES.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="option"
                    className={hover === item.label ? "is-on" : ""}
                    onMouseEnter={() => setHover(item.label)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(item.label)}
                    onBlur={() => setHover(null)}
                    onClick={() => {
                      setText(item.text);
                      setOpen(false);
                      setHover(null);
                    }}
                  >
                    <span>{item.label}</span>
                    {hover === item.label ? <small>{item.text}</small> : null}
                  </button>
                ))}
              </div>,
              document.body,
            )
          : null}
      </div>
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
