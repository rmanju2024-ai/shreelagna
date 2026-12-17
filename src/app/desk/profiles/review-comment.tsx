"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { useEffect, useId, useRef, useState } from "react";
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
  { label: "Plan ending", text: "Your plan is about to end. Please renew it so you can stay in touch with interested profiles." },
  { label: "Your own photograph", text: "Please use a clear photograph of yourself, not a group photo." },
  { label: "Clear video", text: "Please upload a short, clear video of yourself." },
  { label: "Clear voice note", text: "Please record a short, clear voice note." },
  { label: "Check date of birth", text: "Please check your date of birth and age." },
  { label: "Add your city", text: "Please add the city you live in." },
  { label: "Add family details", text: "Please add a few family details." },
  { label: "Check the name", text: "Please check that the name matches your details." },
  { label: "Remove a link", text: "Please remove website links from the profile text." },
];

export function ReviewComment({
  inputClass,
  rows = 1,
  readOnly = false,
  value,
  onValueChange,
}: {
  inputClass: string;
  rows?: number;
  readOnly?: boolean;
  value?: string;
  onValueChange?: (text: string) => void;
}) {
  const [innerText, setInnerText] = useState("");
  const controlled = value !== undefined;
  const text = controlled ? value : innerText;
  const setText = (next: string) => {
    if (!controlled) setInnerText(next);
    onValueChange?.(next);
  };
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const ready = useMounted();
  const pickId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== pickId) setOpen(false);
    };
    window.addEventListener("desk-comment-open", onOther);
    return () => window.removeEventListener("desk-comment-open", onOther);
  }, [pickId]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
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
          disabled={readOnly}
          onClick={() => {
            if (readOnly) return;
            setOpen((value) => {
              const next = !value;
              if (next) window.dispatchEvent(new CustomEvent("desk-comment-open", { detail: pickId }));
              return next;
            });
          }}
        >
          Use a comment
        </button>
        {open && ready && !readOnly
          ? createPortal(
              <div ref={menuRef} className="desk-comment-menu" role="listbox" aria-label="Comment templates">
                {TEMPLATES.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="option"
                    aria-selected={hover === item.label}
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
        rows={rows}
        maxLength={500}
        placeholder="Comment for the member"
        className={inputClass}
        value={text}
        readOnly={readOnly}
        aria-label="Comment for the member"
        onChange={(event) => setText(event.target.value)}
      />
    </>
  );
}
