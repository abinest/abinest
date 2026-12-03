import { mount } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { useCallError } from "@/composables/useCallError";
import { CameraError, ScreenShareError } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";

function messageOf(error: unknown): string {
  let message = "";
  const Probe = defineComponent({
    setup() {
      message = useCallError().callErrorMessage(error);
      return () => h("div");
    },
  });
  mount(Probe, { global: { plugins: [i18n] } });
  return message;
}

describe("useCallError", () => {
  it.each([
    ["en", "That call has ended."],
    ["tr", "Bu arama sona erdi."],
  ] as const)("says in %s that the call has ended", (locale, expected) => {
    const error = new AxiosError("Conflict", undefined, undefined, undefined, {
      status: 409,
      data: {
        type: "about:blank",
        title: "Conflict",
        status: 409,
        detail: "The call has ended.",
        code: "CALL_ENDED",
        traceId: "trace",
      },
    } as AxiosResponse);
    const previous = i18n.global.locale.value;
    i18n.global.locale.value = locale;

    const message = messageOf(error);
    i18n.global.locale.value = previous;

    expect(message).toBe(expected);
  });

  it.each([
    ["screen share", new ScreenShareError(), "calls.screen.failed"],
    ["camera", new CameraError(), "calls.camera.failed"],
  ])("names a failed %s rather than the call connection", (_case, error, key) => {
    const message = messageOf(error);

    expect(message).toBe(i18n.global.t(key));
    expect(message).not.toBe(key);
  });
});
