import { type UploadLimits } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { filesApi } from "@/api/files.api";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import RichMessageField from "@/components/rooms/RichMessageField.vue";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { i18n } from "@/plugins/i18n";

const api = vi.hoisted(() => ({ read: vi.fn() }));

vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: api }));

const MIB = 1_048_576;

function publicSettings(overrides: Partial<UploadLimits> = {}) {
  return {
    appName: "abinest",
    callsEnabled: false,
    uploadLimits: {
      maxByteSize: 10 * MIB,
      allowedExtensions: null,
      maxAttachments: null,
      ...overrides,
    },
  };
}

function file(name: string, size = 4): File {
  const made = new File(["data"], name);
  Object.defineProperty(made, "size", { value: size });
  return made;
}

const composers = [
  ["compact composer", MessageComposer, { body: "", roomId: "r1", submitLabel: "Send" }],
  ["thread composer", ThreadComposer, { title: "Lunch", body: "", roomId: "r1" }],
] as const;

describe.each(composers)("%s upload limits", (_label, component, props) => {
  let wrapper: VueWrapper;
  const upload = vi.spyOn(filesApi, "upload");

  beforeEach(() => {
    api.read.mockReset().mockResolvedValue(publicSettings());
    upload.mockReset().mockImplementation(async (source) => ({
      id: `id-${source.name}`,
      originalName: source.name,
      mimeType: "application/octet-stream",
      byteSize: source.size,
      createdAt: "2026-01-02T00:00:00.000Z",
    }));
  });

  afterEach(() => {
    wrapper.unmount();
    document.body.innerHTML = "";
    i18n.global.locale.value = "en";
  });

  async function mountWith(): Promise<void> {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    wrapper = mount(component, {
      props: props as never,
      global: { plugins: [i18n, [VueQueryPlugin, { queryClient }], createPinia()] as never },
      attachTo: document.body,
    });
    await flushPromises();
  }

  async function choose(...files: File[]): Promise<void> {
    wrapper.findComponent(RichMessageField).vm.$emit("files", files);
    await flushPromises();
  }

  async function send(): Promise<void> {
    await wrapper.find("form").trigger("submit");
    await flushPromises();
  }

  const chips = () => wrapper.findAll(".attachment-file-chip");
  const picker = () => wrapper.find('input[type="file"]');

  it("accepts any file in the picker without an allowlist", async () => {
    await mountWith();

    expect(picker().attributes("accept")).toBeUndefined();
  });

  it("restricts the picker to the allowlist and names it for a rejected file", async () => {
    api.read.mockResolvedValue(publicSettings({ allowedExtensions: ["pdf", "png"] }));
    await mountWith();
    await choose(file("notes.txt"));

    expect(picker().attributes("accept")).toBe(".pdf,.png");
    expect(chips()).toHaveLength(0);
    expect(wrapper.text()).toContain("Only these file types can be attached: pdf, png.");
  });

  it("names the maximum size in the active locale", async () => {
    await mountWith();
    await choose(file("big.bin", 11 * MIB));
    expect(chips()).toHaveLength(0);
    expect(wrapper.text()).toContain("Files can be at most 10 MB.");

    i18n.global.locale.value = "tr";
    await flushPromises();
    expect(wrapper.text()).toContain("Dosyalar en fazla 10 MB olabilir.");
  });

  it.each([
    [1, "A message can have at most 1 file."],
    [2, "A message can have at most 2 files."],
  ])("adds files up to a limit of %i and names it", async (maxAttachments, text) => {
    api.read.mockResolvedValue(publicSettings({ maxAttachments }));
    await mountWith();
    await choose(file("a.bin"), file("b.bin"), file("c.bin"));

    expect(chips()).toHaveLength(maxAttachments);
    expect(wrapper.text()).toContain(text);
  });

  it("uploads and submits nothing when a limit was lowered before send", async () => {
    await mountWith();
    await choose(file("a.bin"), file("b.bin"), file("c.bin"));
    api.read.mockResolvedValue(publicSettings({ maxAttachments: 2 }));
    await send();

    expect(upload).not.toHaveBeenCalled();
    expect(wrapper.emitted("submit")).toBeUndefined();
    expect(chips()).toHaveLength(3);
    expect(wrapper.text()).toContain("A message can have at most 2 files.");
  });

  it("leaves the decision to the API when the settings cannot be read", async () => {
    api.read.mockRejectedValue(new Error("offline"));
    await mountWith();
    await choose(file("big.exe", 100 * MIB));
    expect(chips()).toHaveLength(1);

    await send();

    expect(upload).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted("submit")).toHaveLength(1);
  });

  it("shows a limit error from an upload and reads the settings again", async () => {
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
    upload.mockRejectedValue(new AxiosError("rejected", undefined, undefined, undefined, response));
    await mountWith();
    await choose(file("a.bin"));
    api.read.mockClear();
    await send();

    expect(wrapper.text()).toContain("This file is too large.");
    // One read before the upload, one after the rejection.
    expect(api.read).toHaveBeenCalledTimes(2);
  });
});
