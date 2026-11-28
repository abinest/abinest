import { afterEach, describe, expect, it, vi } from "vitest";

import { playWaitingTone, startRingtone, stopRingtone } from "@/lib/call-sounds";

const clips = vi.hoisted(() => [] as { path: string; loop: boolean }[]);
const play = vi.fn();
const pause = vi.fn();

vi.stubGlobal(
  "Audio",
  class {
    loop = false;
    currentTime = 0;
    play = play;
    pause = pause;
    constructor(readonly path: string) {
      clips.push(this);
    }
  },
);

describe("call sounds", () => {
  afterEach(() => {
    stopRingtone();
    vi.clearAllMocks();
  });

  it("plays the waiting tone once, without looping", () => {
    play.mockResolvedValue(undefined);
    const before = clips.length;

    playWaitingTone();

    expect(clips.slice(before)).toMatchObject([{ path: "/sounds/call-waiting.mp3", loop: false }]);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("loops one ringtone clip until stopped, tolerating a blocked autoplay", () => {
    play.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));

    startRingtone();
    startRingtone();
    stopRingtone();

    expect(clips.filter((clip) => clip.path === "/sounds/call-ringtone.mp3")).toMatchObject([
      { loop: true },
    ]);
    expect(play).toHaveBeenCalledTimes(2);
    expect(pause).toHaveBeenCalledTimes(1);
  });
});
