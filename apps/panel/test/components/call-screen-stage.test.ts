import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import CallScreenStage from "@/components/call/CallScreenStage.vue";
import { i18n } from "@/plugins/i18n";

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params);

describe("CallScreenStage", () => {
  const requestFullscreen = vi.fn();
  const exitFullscreen = vi.fn();

  function define(target: object, name: string, value: unknown): void {
    Object.defineProperty(target, name, { configurable: true, value });
  }

  beforeEach(() => {
    vi.resetAllMocks();
    i18n.global.locale.value = "en";
    requestFullscreen.mockResolvedValue(undefined);
    exitFullscreen.mockResolvedValue(undefined);
    define(document, "fullscreenEnabled", true);
    define(document, "fullscreenElement", null);
    define(document, "exitFullscreen", exitFullscreen);
    define(HTMLElement.prototype, "requestFullscreen", requestFullscreen);
  });

  afterEach(() => {
    Reflect.deleteProperty(document, "fullscreenEnabled");
    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(document, "exitFullscreen");
    Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
  });

  function stage(stream = new MediaStream()) {
    return mount(CallScreenStage, {
      props: { stream, sharer: "Bora" },
      global: { plugins: [i18n] },
    });
  }

  const videoOf = (wrapper: ReturnType<typeof stage>) =>
    wrapper.get("video").element as HTMLVideoElement;

  it("plays the stream silently and inline", async () => {
    const stream = new MediaStream();

    const wrapper = stage(stream);

    expect(videoOf(wrapper).srcObject).toBe(stream);
    expect(videoOf(wrapper).muted).toBe(true);
    expect(wrapper.get("video").attributes()).toHaveProperty("autoplay");
    expect(wrapper.get("video").attributes()).toHaveProperty("playsinline");
  });

  it("follows a new stream", async () => {
    const wrapper = stage();
    const next = new MediaStream();

    await wrapper.setProps({ stream: next });

    expect(videoOf(wrapper).srcObject).toBe(next);
  });

  it.each(["en", "tr"] as const)("names the sharer in %s", (locale) => {
    i18n.global.locale.value = locale;

    const wrapper = stage();

    expect(wrapper.get("video").attributes("aria-label")).toBe(
      t("calls.screen.stage", { name: "Bora" }),
    );
  });

  it("renames the screen when someone else takes over", async () => {
    const wrapper = stage();

    await wrapper.setProps({ stream: new MediaStream(), sharer: "Cem" });

    expect(wrapper.get("video").attributes("aria-label")).toBe(
      t("calls.screen.stage", { name: "Cem" }),
    );
  });

  it("takes only the stage full screen, and back", async () => {
    const wrapper = stage();
    const button = wrapper.get("[data-action='fullscreen']");
    expect(button.attributes("aria-label")).toBe(t("calls.screen.fullscreen"));

    await button.trigger("click");
    expect(requestFullscreen.mock.contexts).toEqual([wrapper.element]);

    define(document, "fullscreenElement", wrapper.element);
    document.dispatchEvent(new Event("fullscreenchange"));
    await wrapper.vm.$nextTick();
    expect(button.attributes("aria-label")).toBe(t("calls.screen.exitFullscreen"));

    await button.trigger("click");
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it("offers no full screen where the browser has none", () => {
    define(document, "fullscreenEnabled", false);

    expect(stage().find("[data-action='fullscreen']").exists()).toBe(false);
  });
});
