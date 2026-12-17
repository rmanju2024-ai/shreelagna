"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IntroductionPath, type IntroGate } from "@/app/app/profiles/introduction-path";
import { removeUnpickedIntros, saveAboutIntro, saveIntroChoice } from "@/app/app/profiles/actions";
import { aboutPlainText } from "@/lib/profile/about-html";
import { btnHero, btnHeroGhost } from "@/lib/ui/classes";

type Clip = { id: string; kind: string; storage_path: string };

export function IntroductionEditor({
  profileId,
  userId,
  memberCode: _memberCode,
  creatorRelationship: _creatorRelationship,
  about,
  introShown: _introShown,
  video,
  audio,
  self,
  cancelHref,
  nextTabHref,
  watermark,
}: {
  profileId: string;
  userId: string;
  memberCode?: string;
  creatorRelationship?: string;
  about: string;
  introShown?: string | null;
  video: Clip | null;
  audio: Clip | null;
  self: boolean;
  cancelHref?: string;
  nextTabHref?: string;
  watermark?: string;
}) {
  const [gate, setGate] = useState<IntroGate>({
    confirmed: false,
    ready: false,
    reason: "Choose one or two ways to introduce, then confirm.",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storedMessage, setStoredMessage] = useState<string | null>(null);
  const onGate = useCallback((next: IntroGate) => setGate(next), []);
  const router = useRouter();

  async function save() {
    if (saving || !gate.ready) return;
    const area = document.querySelector<HTMLTextAreaElement>('textarea[name="about"]');
    const text = area ? String(area.value ?? "") : about;
    setSaving(true);
    setError(null);
    const wordsOn = document.querySelector<HTMLInputElement>('input[name="intro_lane"][value="words"]:checked');
    if (wordsOn && aboutPlainText(text).length) {
      const words = await saveAboutIntro(profileId, text);
      if (!words.ok) {
        setError(words.error);
        setSaving(false);
        return;
      }
      if (words.warning) setStoredMessage(`Saved. ${words.warning}`);
    }
    const videoOn = document.querySelector<HTMLInputElement>('input[name="intro_lane"][value="video"]:checked');
    const voiceOn = document.querySelector<HTMLInputElement>('input[name="intro_lane"][value="voice"]:checked');
    const unpicked: ("video" | "audio" | "about")[] = [];
    if (!wordsOn) unpicked.push("about");
    if (!videoOn) unpicked.push("video");
    if (!voiceOn) unpicked.push("audio");
    if (unpicked.length) {
      const cleared = await removeUnpickedIntros(profileId, unpicked);
      if (!cleared.ok) {
        setError(cleared.error);
        setSaving(false);
        return;
      }
    }
    const shown = videoOn ? "video" : voiceOn ? "audio" : null;
    if (shown) {
      const choice = await saveIntroChoice(profileId, shown);
      if (!choice.ok) {
        setError(choice.error);
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    router.refresh();
    setStoredMessage((current) => current ?? "Saved. You can keep editing, or go back when you are done.");
  }

  return (
    <section className="form-3d-panel">
      <p className="form-3d-kicker">Introduction</p>
      <h2 className="form-3d-title">
        Introduce yourself in the way that feels natural
        <span className="field-star" aria-hidden>
          *
        </span>
      </h2>
      <div className="gold-ornament" />
      <IntroductionPath
        profileId={profileId}
        userId={userId}
        about={about}
        video={video}
        audio={audio}
        self={self}
        watermark={watermark}
        onGate={onGate}
      />
      {error ? (
        <p className="atelier-alert">{error}</p>
      ) : null}
      {storedMessage ? <p className="atelier-ok">{storedMessage}</p> : null}
      {!gate.ready && gate.reason ? (
        <p className="form-3d-hint" role="status">
          {gate.reason}
        </p>
      ) : null}
      <div className="form-3d-actions mt-6">
        {cancelHref ? (
          <Link href={cancelHref} replace className={`${btnHeroGhost} form-3d-cancel`}>
            {gate.ready ? "Done" : "Cancel"}
          </Link>
        ) : null}
        <button
          type="button"
          className={`${gate.ready ? btnHero : btnHeroGhost} form-3d-save`}
          disabled={!gate.ready || saving}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {nextTabHref ? (
          <Link href={nextTabHref} replace className={`${btnHero} form-3d-save`}>
            Next
          </Link>
        ) : null}
      </div>
    </section>
  );
}
