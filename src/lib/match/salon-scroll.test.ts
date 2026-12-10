// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { pinChatStageToEnd, scheduleChatStagePin } from "./salon-scroll";

afterEach(() => {
  vi.useRealTimers();
});

function fakeStage(scrollHeight = 2000) {
  let scrollTop = 0;
  return {
    get scrollHeight() {
      return scrollHeight;
    },
    get scrollTop() {
      return scrollTop;
    },
    set scrollTop(value: number) {
      scrollTop = value;
    },
  } as HTMLElement;
}

describe("salon chat stage scroll", () => {
  it("pins scrollTop to the end of the stage", () => {
    const stage = fakeStage(1800);
    pinChatStageToEnd(stage);
    expect(stage.scrollTop).toBe(1800);
  });

  it("scrolls the end sentinel into view when provided", () => {
    const stage = fakeStage(2200);
    const end = { scrollIntoView: vi.fn() } as unknown as HTMLElement;
    pinChatStageToEnd(stage, end);
    expect(end.scrollIntoView).toHaveBeenCalledWith({ block: "end", inline: "nearest" });
    expect(stage.scrollTop).toBe(2200);
  });

  it("retries the pin while layout settles, then stops", () => {
    vi.useFakeTimers();
    const stage = fakeStage(900);
    const shouldPin = vi.fn(() => true);
    const stop = scheduleChatStagePin(() => stage, { shouldPin, settleMs: 200 });

    expect(stage.scrollTop).toBe(900);
    stage.scrollTop = 0;
    vi.advanceTimersByTime(48);
    expect(stage.scrollTop).toBe(900);

    stage.scrollTop = 0;
    stop();
    vi.advanceTimersByTime(500);
    expect(stage.scrollTop).toBe(0);
  });

  it("skips pinning when shouldPin is false", () => {
    const stage = fakeStage(1200);
    stage.scrollTop = 10;
    const stop = scheduleChatStagePin(() => stage, { shouldPin: () => false });
    expect(stage.scrollTop).toBe(10);
    stop();
  });
});
