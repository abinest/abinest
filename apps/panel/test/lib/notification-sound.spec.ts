import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createSoundScheduler,
  isForegroundRoom,
  preloadSoundPaths,
  soundCandidate,
  type SoundCooldownMessage,
} from "../../src/lib/notification-sound.ts";

const open: Parameters<typeof soundCandidate>[0] = {
  mode: "ALL",
  mentioned: false,
  muted: false,
  foreground: false,
  increased: true,
  firstLoad: false,
};

describe("soundCandidate", () => {
  it("plays the general sound for a plain unread", () => {
    assert.equal(soundCandidate(open), "general");
  });

  it("does not consult availability, so do-not-disturb still dings", () => {
    assert.equal(soundCandidate(open), "general");
  });

  it("stays silent on first load, a foreground room, and a count that did not rise", () => {
    assert.equal(soundCandidate({ ...open, firstLoad: true }), null);
    assert.equal(soundCandidate({ ...open, foreground: false, increased: false }), null);
    assert.equal(isForegroundRoom("room-1", "room-1", true), true);
    assert.equal(soundCandidate({ ...open, foreground: true }), null);
  });

  it("suppresses a muted non-mention and lets a mention through", () => {
    assert.equal(soundCandidate({ ...open, muted: true }), null);
    assert.equal(soundCandidate({ ...open, muted: true, mentioned: true }), "mention");
    assert.equal(
      soundCandidate({ ...open, mode: "MENTIONS", muted: true, mentioned: true }),
      "mention",
    );
  });

  it("ignores plain unreads in mentions mode and everything in silent mode", () => {
    assert.equal(soundCandidate({ ...open, mode: "MENTIONS" }), null);
    assert.equal(soundCandidate({ ...open, mode: "SILENT", mentioned: true }), null);
  });
});

describe("preloadSoundPaths", () => {
  it("requests only the two stored ids", () => {
    assert.deepEqual(
      preloadSoundPaths({ notificationSoundId: "bounce", mentionSoundId: "glass" }),
      ["/sounds/bounce.mp3", "/sounds/glass.mp3"],
    );
    assert.deepEqual(preloadSoundPaths({ notificationSoundId: "pop", mentionSoundId: "pop" }), [
      "/sounds/pop.mp3",
    ]);
  });
});

function pairSchedulers(now: () => number): {
  played: string[][];
  first: ReturnType<typeof createSoundScheduler>;
  second: ReturnType<typeof createSoundScheduler>;
} {
  const played: string[][] = [[], []];
  const schedulers: ReturnType<typeof createSoundScheduler>[] = [];
  const bus = {
    deliver(from: number, message: SoundCooldownMessage) {
      schedulers.forEach((scheduler, index) => {
        if (index !== from) {
          scheduler.receive(message);
        }
      });
    },
  };
  for (let index = 0; index < 2; index += 1) {
    const tab = index;
    schedulers.push(
      createSoundScheduler({
        now,
        play: (kind) => {
          played[tab]?.push(kind);
        },
        publish: (message) => {
          bus.deliver(tab, message);
        },
      }),
    );
  }
  const first = schedulers[0];
  const second = schedulers[1];
  if (!first || !second) {
    throw new Error("schedulers missing");
  }
  return { played, first, second };
}

describe("createSoundScheduler", () => {
  it("plays one sound for a burst and lets a mention win the window", () => {
    const { played, first } = pairSchedulers(() => 0);
    first.push("general");
    first.push("general");
    first.push("general");
    first.flush();
    assert.deepEqual(played[0], ["general"]);

    const mentionWindow = pairSchedulers(() => 0);
    mentionWindow.first.push("general");
    mentionWindow.first.push("mention");
    mentionWindow.first.flush();
    assert.deepEqual(mentionWindow.played[0], ["mention"]);
  });

  it("swallows a follow-up during cooldown and shares that cooldown with another tab", () => {
    let now = 0;
    const { played, first, second } = pairSchedulers(() => now);
    first.push("general");
    first.flush();
    now = 1_000;
    first.push("general");
    first.flush();
    second.push("general");
    second.flush();
    assert.deepEqual(played[0], ["general"]);
    assert.deepEqual(played[1], []);
  });
});
