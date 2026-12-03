import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it } from "vitest";

import { activeCall } from "./call-fixtures";

import CallQuality from "@/components/call/CallQuality.vue";
import CallTile from "@/components/call/CallTile.vue";
import { i18n } from "@/plugins/i18n";

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params);
const bora = activeCall("c1").participants[0]!;

function tile(props: Record<string, unknown> = {}) {
  return mount(CallTile, {
    props: { participant: bora, ...props },
    global: { plugins: [i18n] },
  });
}

describe("CallTile", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en";
  });

  it("shows the participant's face and label with no adornments", () => {
    const wrapper = tile();

    expect(wrapper.text()).toContain("Bora");
    expect(wrapper.find(".n-avatar").exists()).toBe(true);
    expect(wrapper.text()).not.toContain(t("calls.you"));
    expect(wrapper.text()).not.toContain(t("calls.ringing"));
    expect(wrapper.find("[role='img']").exists()).toBe(false);
    expect(wrapper.find(".call-tile-face--speaking").exists()).toBe(false);
  });

  it("keeps the speaking and muted indicators when compact", () => {
    const wrapper = tile({ compact: true, speaking: true, muted: true });

    expect(wrapper.find(".call-tile--compact").exists()).toBe(true);
    expect(wrapper.find(".call-tile-face--speaking").exists()).toBe(true);
    expect(wrapper.find("[role='img']").exists()).toBe(true);
    expect(wrapper.find(".call-tile-status").exists()).toBe(false);
    expect(wrapper.text()).toContain("Bora");
  });

  it("identifies the current user", () => {
    expect(tile({ self: true }).text()).toContain(t("calls.you"));
  });

  it("marks a ringing participant with a ring and words", () => {
    const wrapper = tile({ ringing: true });

    expect(wrapper.find(".call-tile-face--ringing").exists()).toBe(true);
    expect(wrapper.text()).toContain(t("calls.ringing"));
  });

  it("marks a speaker without announcing it", async () => {
    const wrapper = tile({ speaking: true });

    expect(wrapper.find(".call-tile-face--speaking").exists()).toBe(true);
    expect(wrapper.find("[role='status'], [aria-live]").exists()).toBe(false);

    await wrapper.setProps({ speaking: false });
    expect(wrapper.find(".call-tile-face--speaking").exists()).toBe(false);
  });

  it.each(["en", "tr"] as const)("labels a muted peer by name in %s", (locale) => {
    i18n.global.locale.value = locale;

    const badge = tile({ muted: true }).get("[role='img']");

    expect(badge.attributes("aria-label")).toBe(t("calls.peerMuted", { name: "Bora" }));
  });

  it("labels the current user's own mute without a name", () => {
    const badge = tile({ muted: true, self: true }).get("[role='img']");

    expect(badge.attributes("aria-label")).toBe(t("calls.mutedBadge"));
  });

  // happy-dom only accepts its own MediaStream as a source.
  const stream = () => new MediaStream();
  const video = (wrapper: ReturnType<typeof tile>) => wrapper.get("video");

  it("shows the camera in place of the avatar, and follows a new stream", async () => {
    const first = stream();
    const wrapper = tile({ stream: first });

    expect(wrapper.find(".n-avatar").exists()).toBe(false);
    expect((video(wrapper).element as HTMLVideoElement).srcObject).toBe(first);
    expect((video(wrapper).element as HTMLVideoElement).muted).toBe(true);
    expect(video(wrapper).attributes()).toHaveProperty("autoplay");
    expect(video(wrapper).attributes()).toHaveProperty("playsinline");
    expect(wrapper.text()).toContain("Bora");

    const second = stream();
    await wrapper.setProps({ stream: second });
    expect((video(wrapper).element as HTMLVideoElement).srcObject).toBe(second);
  });

  it("returns to the avatar when the stream goes away", async () => {
    const wrapper = tile({ stream: stream() });

    await wrapper.setProps({ stream: null });

    expect(wrapper.find("video").exists()).toBe(false);
    expect(wrapper.find(".n-avatar").exists()).toBe(true);
  });

  it.each(["en", "tr"] as const)("names the participant on the video in %s", (locale) => {
    i18n.global.locale.value = locale;

    const wrapper = tile({ stream: stream() });

    expect(video(wrapper).attributes("aria-label")).toBe(t("calls.camera.video", { name: "Bora" }));
  });

  it("mirrors the video only when asked", async () => {
    const wrapper = tile({ stream: stream() });
    expect(video(wrapper).classes()).not.toContain("call-tile-video--mirrored");

    await wrapper.setProps({ mirrored: true });
    expect(video(wrapper).classes()).toContain("call-tile-video--mirrored");
  });

  it("keeps the muted and speaking indicators on video", () => {
    const wrapper = tile({ stream: stream(), muted: true, speaking: true });

    expect(wrapper.find("[role='img']").exists()).toBe(true);
    expect(wrapper.find(".call-tile-face--speaking video").exists()).toBe(true);
  });
});

describe("CallQuality", () => {
  const quality = (level: string) =>
    mount(CallQuality, { props: { quality: level as never }, global: { plugins: [i18n] } });

  beforeEach(() => {
    i18n.global.locale.value = "en";
  });

  it.each(["excellent", "good", "poor", "lost"])("labels %s quality with an icon", (level) => {
    const wrapper = quality(level);

    expect(wrapper.text()).toBe(t(`calls.quality.${level}`));
    expect(wrapper.find("svg").exists()).toBe(true);
  });

  it("sets poor and lost apart from good", () => {
    const colour = (level: string) =>
      quality(level).get("[data-quality]").attributes("style") ?? "";

    expect(colour("poor")).not.toBe(colour("good"));
    expect(colour("lost")).not.toBe(colour("good"));
    expect(colour("lost")).not.toBe(colour("poor"));
  });

  it("shows nothing before a quality is reported", () => {
    expect(quality("unknown").text()).toBe("");
  });
});
