import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { activeCall, endedCall, groupCall, groupDirectory, ringingForMe } from "./call-fixtures";
import { queryPlugin } from "./helpers";

import IncomingCallDialog from "@/components/call/IncomingCallDialog.vue";
import { MicrophoneUnavailableError } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({ live: vi.fn(), accept: vi.fn(), decline: vi.fn() }));
const media = vi.hoisted(() => ({ requestMicrophone: vi.fn(), connectCallMedia: vi.fn() }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
const rooms = vi.hoisted(() => ({ directory: vi.fn() }));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/api/rooms.api", () => ({ roomsApi: rooms }));
vi.mock("@/lib/call-media", async (original) => ({
  ...(await original<object>()),
  ...media,
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const t = (key: string) => i18n.global.t(key);
const page = () => new DOMWrapper(document.body);
const dialog = () => page().find("[role='dialog']");
const button = (action: "accept" | "decline") => dialog().get(`[data-action='${action}']`);

describe("IncomingCallDialog", () => {
  let wrapper: VueWrapper;

  beforeEach(() => {
    vi.resetAllMocks();
    document.body.innerHTML = "";
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    i18n.global.locale.value = "en";
    api.live.mockResolvedValue({ calls: [] });
    rooms.directory.mockResolvedValue(groupDirectory("Project Team"));
    media.requestMicrophone.mockResolvedValue({ release: vi.fn() });
    media.connectCallMedia.mockResolvedValue({
      setMuted: vi.fn(),
      setVisibleCameras: vi.fn(),
      disconnect: vi.fn(),
    });
    api.accept.mockResolvedValue({
      call: activeCall("in"),
      connection: { token: "t" },
    });
  });

  afterEach(() => {
    wrapper.unmount();
  });

  const isOpen = () => dialog().exists();

  async function render(): Promise<void> {
    wrapper = mount(IncomingCallDialog, {
      global: { plugins: [i18n, queryPlugin()], stubs: { transition: true } },
      attachTo: document.body,
    });
    await flushPromises();
  }

  async function ring(): Promise<void> {
    await render();
    useCallStore().apply(ringingForMe("in"));
    await flushPromises();
    expect(isOpen()).toBe(true);
  }

  async function click(action: "accept" | "decline"): Promise<void> {
    await button(action).trigger("click");
    await flushPromises();
  }

  it("is absent without an incoming call", async () => {
    await render();

    expect(dialog().exists()).toBe(false);
  });

  it.each(["en", "tr"] as const)("names the caller and both actions in %s", async (locale) => {
    i18n.global.locale.value = locale;

    await ring();

    expect(dialog().text()).toContain("Bora");
    expect(dialog().text()).toContain(t("calls.incoming"));
    expect(dialog().find(".person-avatar").exists()).toBe(true);
    for (const [action, key] of [
      ["accept", "calls.accept"],
      ["decline", "calls.decline"],
    ] as const) {
      expect(button(action).attributes("aria-label")).toBe(t(key));
      expect(button(action).element.parentElement!.textContent.trim()).toBe(t(key));
    }
    expect(dialog().text()).toContain("bora@example.com");
    expect(dialog().text()).not.toContain(t("calls.busyElsewhere"));
  });

  it.each([
    ["en", "Project Team"],
    ["tr", "Ada, Bora"],
  ] as const)(
    "heads a group card with the group and names the caller in %s",
    async (locale, name) => {
      i18n.global.locale.value = locale;
      rooms.directory.mockResolvedValue(groupDirectory(name));
      await render();

      useCallStore().apply(
        groupCall(
          [
            ["bora", "JOINED"],
            ["me", "RINGING"],
            ["cem", "RINGING"],
          ],
          { status: "RINGING" },
        ),
      );
      await flushPromises();

      const caller = i18n.global.t("calls.incomingFrom", { name: "Bora" });
      expect(dialog().get("h2").text()).toBe(name);
      expect(dialog().text()).toContain(caller);
      expect(dialog().find(".person-avatar").exists()).toBe(true);
      expect(dialog().text()).not.toContain("bora@example.com");
      expect(page().get(".incoming-call-announcer").text()).toBe(
        `${t("calls.incoming")}: ${name}, ${caller}`,
      );
    },
  );

  it("takes no focus from what the user is typing in", async () => {
    const field = document.body.appendChild(document.createElement("textarea"));
    await render();
    field.focus();

    useCallStore().apply(ringingForMe("in"));
    await flushPromises();

    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(field);
  });

  it("does not block the page", async () => {
    await ring();

    expect(dialog().attributes("aria-modal")).toBeUndefined();
    expect(page().find(".n-modal-mask").exists()).toBe(false);
    expect(page().find(".n-modal-container").exists()).toBe(false);
  });

  it.each(["en", "tr"] as const)("announces the call and the caller in %s", async (locale) => {
    i18n.global.locale.value = locale;
    await render();
    const announcer = () => page().get(".incoming-call-announcer");
    expect(announcer().text()).toBe("");

    useCallStore().apply(ringingForMe("in"));
    await flushPromises();

    expect(announcer().attributes("role")).toBe("alert");
    expect(announcer().text()).toBe(`${t("calls.incoming")}: Bora`);
  });

  it("stays open on Escape and outside clicks", async () => {
    await ring();

    await page().trigger("keydown", { key: "Escape", code: "Escape" });
    await page().trigger("mousedown");
    await page().trigger("click");
    await flushPromises();

    expect(isOpen()).toBe(true);
    expect(api.decline).not.toHaveBeenCalled();
    expect(api.accept).not.toHaveBeenCalled();
  });

  it.each([
    ["answered on another device", activeCall("in")],
    ["cancelled", endedCall("in", "CANCELLED")],
  ])("closes once the call is %s", async (_label, next) => {
    await ring();

    useCallStore().apply(next);
    await flushPromises();

    expect(useCallStore().incoming).toBeNull();
    expect(isOpen()).toBe(false);
  });

  it("accepts without ending anything", async () => {
    await ring();

    await click("accept");

    expect(api.accept).toHaveBeenCalledWith("in", {});
    expect(isOpen()).toBe(false);
  });

  it("declines", async () => {
    api.decline.mockResolvedValue(endedCall("in", "DECLINED"));
    await ring();

    await click("decline");

    expect(api.decline).toHaveBeenCalledWith("in");
    expect(media.requestMicrophone).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  it("keeps ringing and shows why when the microphone is denied", async () => {
    media.requestMicrophone.mockRejectedValue(new MicrophoneUnavailableError());
    await ring();

    await click("accept");

    expect(api.accept).not.toHaveBeenCalled();
    expect(api.decline).not.toHaveBeenCalled();
    expect(useCallStore().incoming?.id).toBe("in");
    expect(isOpen()).toBe(true);
    expect(dialog().get("[role='alert']").text()).toBe(t("calls.micUnavailable"));
    expect(button("accept").attributes("disabled")).toBeUndefined();
  });

  it("reports a call that stopped ringing and closes", async () => {
    api.accept.mockRejectedValue(
      new AxiosError("failed", undefined, undefined, undefined, {
        status: 409,
        data: { type: "t", title: "t", status: 409, code: "CALL_NOT_RINGING", traceId: "x" },
      } as AxiosResponse),
    );
    await ring();

    await click("accept");

    expect(toast.error).toHaveBeenCalledWith(t("errors.CALL_NOT_RINGING"));
    expect(isOpen()).toBe(false);
  });

  describe("while on a call elsewhere", () => {
    beforeEach(() => {
      useCallStore().apply(activeCall("laptop", "cem"));
    });

    it("says so and sends endActive with End & accept", async () => {
      await ring();
      expect(dialog().text()).toContain(t("calls.busyElsewhere"));
      expect(button("accept").attributes("aria-label")).toBe(t("calls.endAndAccept"));

      await click("accept");

      expect(api.accept).toHaveBeenCalledWith("in", { endActive: true });
    });

    it("declines without touching the other call", async () => {
      api.decline.mockResolvedValue(endedCall("in", "DECLINED"));
      await ring();

      await click("decline");

      expect(api.decline).toHaveBeenCalledWith("in");
      expect(useCallStore().calls.laptop?.status).toBe("ACTIVE");
    });
  });
});
