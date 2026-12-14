import { describe, expect, it } from "vitest";
import {
  inferIntroLanes,
  introLaneFull,
  introLanesReady,
  introLanesValid,
  parseIntroLanes,
  toggleIntroLane,
} from "./intro-lanes";

describe("intro lanes", () => {
  it("accepts one or two lanes and rejects empty or three", () => {
    expect(introLanesValid(["words"])).toBe(true);
    expect(introLanesValid(["words", "video"])).toBe(true);
    expect(introLanesValid([])).toBe(false);
    expect(introLanesValid(["words", "video", "voice"])).toBe(true);
    expect(parseIntroLanes(["words", "video", "voice"])).toEqual(["words", "video"]);
  });

  it("does not add a third lane until one is cleared", () => {
    const two = toggleIntroLane(["words"], "video");
    expect(two).toEqual(["words", "video"]);
    expect(introLaneFull(two)).toBe(true);
    expect(toggleIntroLane(two, "voice")).toEqual(["words", "video"]);
    expect(toggleIntroLane(two, "words")).toEqual(["video"]);
  });

  it("blocks Next until every chosen lane is filled", () => {
    expect(introLanesReady(["video", "voice"], { videoOk: true, voiceOk: false }).reason).toMatch(/voice/i);
    expect(introLanesReady(["words"], { wordsOk: true })).toEqual({ ready: true, reason: null });
    expect(introLanesReady([], { wordsOk: true }).ready).toBe(false);
  });

  it("infers filled lanes, and prefers a stored pair when changing from words-only", () => {
    expect(inferIntroLanes({ hasWords: true })).toEqual(["words"]);
    expect(inferIntroLanes({ hasWords: true, stored: "video,voice" })).toEqual(["video", "voice"]);
  });
});
