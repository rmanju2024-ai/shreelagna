"use client";

import { useEffect, useMemo, useState } from "react";
import { AboutEditor } from "@/app/app/profiles/about-editor";
import { IntroStudio } from "@/app/app/profiles/media-studio";
import { FieldHelp } from "@/app/app/profiles/field-help";
import { ABOUT_MAX, ABOUT_MIN, aboutPlainText } from "@/lib/profile/about-html";
import {
  type IntroLane,
  inferIntroLanes,
  introLaneFull,
  introLanesReady,
  introLanesValid,
  readStoredIntroLanes,
  toggleIntroLane,
  writeStoredIntroLanes,
} from "@/lib/profile/intro-lanes";
import { btnGold, btnHeroGhost } from "@/lib/ui/classes";

type Clip = { id: string; kind: string; storage_path: string };

const LANE_COPY: Record<IntroLane, { title: string; line: string }> = {
  words: { title: "Words", line: "Write About in your own words" },
  video: { title: "Video", line: "A short clip, up to 90 seconds and 100 MB" },
  voice: { title: "Voice", line: "A voice note, under 3 minutes" },
};

function IntroTips() {
  return (
    <div className="intro-tips">
      <p className="intro-privacy-note" role="note">
        Keep mobile, email, WhatsApp, and home address off this introduction. Contact opens through
        Marriage Connect after interest — sharing it here skips that and will be removed on review.
      </p>
      <section className="intro-tips-col is-do">
        <h3>Do’s</h3>
        <ul>
          <li>Cover who you are: nature, upbringing, education, and work.</li>
          <li>Mention family, values, faith in daily life, hobbies, and a usual day.</li>
          <li>Include partner expectations — the qualities you hope for in a match.</li>
          <li>Be warm, specific, and honest — in your own voice.</li>
          <li>
            Words: {ABOUT_MIN}–{ABOUT_MAX} characters. Video: under 90 seconds and 100 MB. Voice: under 3
            minutes.
          </li>
        </ul>
      </section>
      <section className="intro-tips-col is-dont">
        <h3>Don’ts</h3>
        <ul>
          <li>
            <strong>Never share</strong> a mobile number, email ID, WhatsApp, or full address in words,
            video, or voice.
          </li>
          <li>Do not paste a copied bio or speak unkindly of family or past matches.</li>
        </ul>
      </section>
    </div>
  );
}

export type IntroGate = { confirmed: boolean; ready: boolean; reason: string | null };

function waitNote(count: number) {
  if (count === 0) return "Tick one box to begin, or two if you want a pair.";
  if (count === 1) return "One way ticked. Confirm, or tick a second box.";
  return "Two ways ticked. Untick one if you want the third instead.";
}

export function IntroductionPath({
  profileId,
  userId,
  about,
  video,
  audio,
  self,
  watermark,
  onGate,
}: {
  profileId: string;
  userId: string;
  about: string;
  video: Clip | null;
  audio: Clip | null;
  self: boolean;
  watermark?: string;
  onGate?: (gate: IntroGate) => void;
}) {
  const wordsOkStart = aboutPlainText(about).length >= ABOUT_MIN;
  const inferred = inferIntroLanes({
    hasWords: wordsOkStart,
    hasVideo: Boolean(video),
    hasAudio: Boolean(audio),
    stored: profileId ? readStoredIntroLanes(profileId) : [],
  });
  const [draft, setDraft] = useState<IntroLane[]>(() => inferred);
  const [confirmed, setConfirmed] = useState(() => introLanesValid(inferred));
  const [videoReady, setVideoReady] = useState(Boolean(video));
  const [audioReady, setAudioReady] = useState(Boolean(audio));
  const [wordsOk, setWordsOk] = useState(wordsOkStart);
  const full = introLaneFull(draft);
  const canConfirm = introLanesValid(draft);
  const wordsOpen = confirmed && draft.includes("words");
  const videoOpen = confirmed && draft.includes("video");
  const voiceOpen = confirmed && draft.includes("voice");

  const gate = useMemo<IntroGate>(() => {
    if (!confirmed) {
      return { confirmed: false, ready: false, reason: "Choose one or two ways to introduce, then confirm." };
    }
    return { confirmed: true, ...introLanesReady(draft, { wordsOk, videoOk: videoReady, voiceOk: audioReady }) };
  }, [audioReady, confirmed, draft, videoReady, wordsOk]);

  useEffect(() => {
    onGate?.(gate);
  }, [gate, onGate]);

  function confirm() {
    if (!canConfirm) return;
    setConfirmed(true);
    writeStoredIntroLanes(profileId, draft);
  }

  return (
    <div className="intro-path">
      <p className="intro-path-lead">
        Tick the boxes. One is enough. Two is the most. Then Confirm.
      </p>
      <p className="intro-path-count" aria-live="polite">
        <b>{draft.length}</b> of 2 selected
      </p>
      <div className="intro-lane-grid" role="group" aria-label="Introduction ways">
        {(["words", "video", "voice"] as const).map((lane) => {
          const on = draft.includes(lane);
          const wait = !confirmed && full && !on;
          const frozen = confirmed;
          return (
            <label
              key={lane}
              className={`intro-lane${on ? " is-on" : ""}${wait ? " is-wait" : ""}${frozen ? " is-frozen" : ""}`}
            >
              <input
                type="checkbox"
                name="intro_lane"
                value={lane}
                checked={on}
                disabled={frozen || wait}
                aria-label={LANE_COPY[lane].title}
                onChange={() => setDraft((current) => toggleIntroLane(current, lane))}
              />
              <span className="intro-lane-box" aria-hidden>
                {on ? "✓" : ""}
              </span>
              <span className="intro-lane-copy">
                <strong>{LANE_COPY[lane].title}</strong>
                <em>{LANE_COPY[lane].line}</em>
                {wait ? <small>Untick one to choose this</small> : null}
                {on ? <small>Ticked</small> : null}
              </span>
            </label>
          );
        })}
      </div>
      <p className="intro-choice-note">
        {confirmed
          ? `Introduction in ${draft.map((lane) => LANE_COPY[lane].title.toLowerCase()).join(" and ")}.`
          : waitNote(draft.length)}
      </p>
      <div className="intro-path-confirm">
        {confirmed ? (
          <button type="button" className={btnHeroGhost} onClick={() => setConfirmed(false)}>
            Change how you introduce
          </button>
        ) : (
          <button type="button" className={canConfirm ? btnGold : btnHeroGhost} disabled={!canConfirm} onClick={confirm}>
            Confirm
          </button>
        )}
      </div>

      {confirmed ? <IntroTips /> : null}

      <div hidden={!wordsOpen} className="intro-choice-body">
        <div className="field-3d">
          <span className="field-3d-label">
            {self ? "About you" : "About them"}
            <span className="field-star" aria-hidden>
              *
            </span>
            <FieldHelp text={`Write ${ABOUT_MIN}–${ABOUT_MAX} characters. No mobile, email, WhatsApp, or address.`} />
          </span>
          <AboutEditor
            name="about"
            required={wordsOpen}
            locked={!wordsOpen}
            min={wordsOpen ? ABOUT_MIN : 0}
            key={about ? "about-saved" : "about-new"}
            placeholder={`Write at least ${ABOUT_MIN} characters — no mobile, email, or address.`}
            defaultValue={about}
            onCount={(count) => setWordsOk(count >= ABOUT_MIN)}
          />
        </div>
      </div>

      <div hidden={!videoOpen} className="intro-choice-body intro-choice-media">
        {profileId && userId ? (
          <IntroStudio
            profileId={profileId}
            userId={userId}
            video={video}
            audio={null}
            hasAbout={wordsOk}
            editable
            offer="video"
            watermark={watermark}
            onStored={() => setVideoReady(true)}
            onCleared={() => setVideoReady(false)}
          />
        ) : (
          <p className="intro-choice-note">The video frame opens after this profile draft is ready.</p>
        )}
      </div>

      <div hidden={!voiceOpen} className="intro-choice-body intro-choice-media">
        {profileId && userId ? (
          <IntroStudio
            profileId={profileId}
            userId={userId}
            video={null}
            audio={audio}
            hasAbout={wordsOk}
            editable
            offer="audio"
            watermark={watermark}
            onStored={() => setAudioReady(true)}
            onCleared={() => setAudioReady(false)}
          />
        ) : (
          <p className="intro-choice-note">The voice frame opens after this profile draft is ready.</p>
        )}
      </div>
    </div>
  );
}
