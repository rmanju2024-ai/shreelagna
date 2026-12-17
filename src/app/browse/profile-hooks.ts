"use client";

import { useEffect, useRef, useState } from "react";
import { saveShortlist } from "@/app/app/profiles/actions";

export function useShortlistToast(profileId: string, shortlisted: boolean, contactLeft: number | null | undefined) {
  const [shortlistMsg, setShortlistMsg] = useState<string | null>(null);
  const [listed, setListed] = useState(shortlisted);
  const shortlistGen = useRef(0);
  const toastTimer = useRef(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("safety");
    const contact = params.get("contact");
    const err = params.get("error");
    const accepted = params.get("accepted");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to an external event (URL, timer, storage or form result)
    if (code === "shortlisted") setShortlistMsg("Added to shortlist");
    if (code === "unshortlisted") setShortlistMsg("Removed from shortlist");
    if (code === "shortlist_error") setShortlistMsg("Could not update shortlist");
    if (err === "incomplete") setShortlistMsg("Fill every required detail first, then you can send a request or view contact.");
    if (accepted === "1") setShortlistMsg("Interest accepted. Profile unlocked.");
    if (contact === "1") {
      const left = contactLeft;
      setShortlistMsg(
        left == null ? "Contact shown." : `Contact shown · ${left} left.`,
      );
    }
    if (code || contact === "1" || err === "incomplete" || accepted === "1") {
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setShortlistMsg(null), 3200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival to show the URL result
  }, []);

  function flashShortlist(text: string) {
    setShortlistMsg(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setShortlistMsg(null), 2200);
  }

  function onShortlistClick() {
    const next = !listed;
    const gen = ++shortlistGen.current;
    setListed(next);
    flashShortlist(next ? "Added to shortlist" : "Removed from shortlist");
    void saveShortlist(profileId, next).then((res) => {
      if (gen !== shortlistGen.current) return;
      if (!res.ok) {
        setListed(!next);
        flashShortlist("Could not update shortlist");
      }
    });
  }

  return { shortlistMsg, listed, onShortlistClick };
}

export function useModalScrollLock(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const scroller = document.querySelector(".discover-scrollport, .app-main");
    const scrollerY = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous || "";
      document.body.style.overflow = "";
      document.body.style.touchAction = "pan-y";
      if (scroller instanceof HTMLElement) {
        scroller.style.overflowY = "auto";
        scroller.style.touchAction = "pan-y";
        scroller.scrollTop = scrollerY;
      }
      const restore = () => {
        window.scrollTo(0, y);
        document.documentElement.scrollTop = y;
        document.body.scrollTop = y;
        if (scroller instanceof HTMLElement) scroller.scrollTop = scrollerY;
      };
      restore();
      window.requestAnimationFrame(restore);
    };
  }, [open]);
}
