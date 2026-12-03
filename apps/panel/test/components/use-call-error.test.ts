import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { useCallError } from "@/composables/useCallError";
import { CameraError, ScreenShareError } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";

describe("useCallError", () => {
  it.each([
    ["screen share", new ScreenShareError(), "calls.screen.failed"],
    ["camera", new CameraError(), "calls.camera.failed"],
  ])("names a failed %s rather than the call connection", (_case, error, key) => {
    let message = "";
    const Probe = defineComponent({
      setup() {
        message = useCallError().callErrorMessage(error);
        return () => h("div");
      },
    });

    mount(Probe, { global: { plugins: [i18n] } });

    expect(message).toBe(i18n.global.t(key));
    expect(message).not.toBe(key);
  });
});
