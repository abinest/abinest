import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { useCallError } from "@/composables/useCallError";
import { ScreenShareError } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";

describe("useCallError", () => {
  it("names a failed screen share rather than the call connection", () => {
    let message = "";
    const Probe = defineComponent({
      setup() {
        message = useCallError().callErrorMessage(new ScreenShareError());
        return () => h("div");
      },
    });

    mount(Probe, { global: { plugins: [i18n] } });

    expect(message).toBe(i18n.global.t("calls.screen.failed"));
    expect(message).not.toBe("calls.screen.failed");
  });
});
