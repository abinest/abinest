import { UPLOAD_PRESETS } from "@abinest/contracts";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { NMessageProvider, NUpload } from "naive-ui";
import { createPinia } from "pinia";
import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";

import { globalConfig } from "./helpers";

import { authApi } from "@/api/auth.api";
import AvatarCropDialog from "@/components/profile/AvatarCropDialog.vue";
import ProfileView from "@/views/profile/ProfileView.vue";

describe("profile avatar picker", () => {
  let wrapper: VueWrapper;

  afterEach(() => {
    wrapper.unmount();
    document.body.innerHTML = "";
  });

  async function pick(name: string, type: string): Promise<void> {
    const config = globalConfig();
    wrapper = mount(
      { render: () => h(NMessageProvider, null, { default: () => h(ProfileView) }) },
      {
        global: {
          plugins: [...(config.plugins as []), createPinia()],
          stubs: { AvatarCropDialog: true },
        },
        attachTo: document.body,
      },
    );
    wrapper.findComponent(NUpload).vm.$emit("change", {
      file: { status: "pending", file: new File(["x"], name, { type }) },
    });
    await flushPromises();
  }

  const cropShown = () => wrapper.findComponent(AvatarCropDialog).props("show");

  it("takes its accept list from the image preset", async () => {
    await pick("me.png", "image/png");

    expect(wrapper.find('input[type="file"]').attributes("accept")).toBe(
      UPLOAD_PRESETS.image.mimeTypes.join(","),
    );
  });

  it.each(UPLOAD_PRESETS.image.mimeTypes)("opens the crop dialog for %s", async (type) => {
    await pick("me", type);

    expect(cropShown()).toBe(true);
  });

  it("shows a translated error when the API rejects the size", async () => {
    const response = {
      status: 422,
      data: {
        type: "about:blank",
        title: "Unprocessable Entity",
        status: 422,
        detail: "File exceeds the maximum upload size.",
        code: "FILE_TOO_LARGE",
        traceId: "trace-1",
      },
    } as AxiosResponse;
    vi.spyOn(authApi, "uploadAvatar").mockRejectedValue(
      new AxiosError("rejected", undefined, undefined, undefined, response),
    );
    await pick("me.png", "image/png");

    wrapper
      .findComponent(AvatarCropDialog)
      .vm.$emit("confirm", new File(["x"], "avatar.jpg", { type: "image/jpeg" }));
    await flushPromises();

    expect(wrapper.findComponent(AvatarCropDialog).props("error")).toBe("This file is too large.");
  });

  it.each(["application/pdf", "image/svg+xml", ""])(
    "shows a translated error and no crop dialog for '%s'",
    async (type) => {
      await pick("file", type);

      expect(cropShown()).toBe(false);
      expect(wrapper.text()).toContain("Choose a JPEG, PNG, GIF, or WebP image.");
    },
  );
});
