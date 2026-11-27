import { ErrorCode } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";

import DirectoryCreateDialog from "@/components/layout/DirectoryCreateDialog.vue";
import { i18n } from "@/plugins/i18n";

const api = vi.hoisted(() => ({ create: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock("@/api/workspaces.api", () => ({ workspacesApi: api }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

function problem(code: ErrorCode, status: number): AxiosError {
  const error = new AxiosError("rejected");
  // Test double: the panel reads only the status and the problem body.
  error.response = {
    status,
    data: { type: "about:blank", title: "Rejected", status, detail: "raw", code, traceId: "t" },
  } as AxiosResponse;
  return error;
}

const show = ref(false);
let wrapper: VueWrapper | undefined;
let invalidate: ReturnType<typeof vi.spyOn>;

async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

const body = () => new DOMWrapper(document.body);

async function openDialog(): Promise<void> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const Host = defineComponent(
    () => () =>
      h(DirectoryCreateDialog, {
        show: show.value,
        projectSlug: "acme",
        "onUpdate:show": (value: boolean) => {
          show.value = value;
        },
      }),
  );
  wrapper = mount(Host, {
    global: { plugins: [i18n, [VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  });
  show.value = true;
  await settle();
}

async function submitName(value: string): Promise<void> {
  await body().find(".directory-create-modal input").setValue(value);
  await body().find(".directory-create-modal form").trigger("submit");
  await settle();
}

beforeEach(() => {
  show.value = false;
  api.create.mockReset();
  toast.success.mockReset();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("DirectoryCreateDialog", () => {
  it("creates the workspace, closes, and acknowledges", async () => {
    api.create.mockResolvedValue(undefined);
    await openDialog();

    await submitName("Design");

    expect(api.create).toHaveBeenCalledWith("acme", { name: "Design" });
    expect(show.value).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["directory"] });
    expect(toast.success).toHaveBeenCalledWith(i18n.global.t("directory.workspaceCreated"));
  });

  it("keeps the dialog open with the translated error when create fails", async () => {
    api.create.mockRejectedValue(problem(ErrorCode.PROJECT_INSUFFICIENT_ROLE, 403));
    await openDialog();

    await submitName("Design");

    expect(show.value).toBe(true);
    expect(body().find(".directory-create-error").text()).toBe(
      i18n.global.t("errors.PROJECT_INSUFFICIENT_ROLE"),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("does not send a blank name", async () => {
    await openDialog();

    await submitName("   ");

    expect(api.create).not.toHaveBeenCalled();
    expect(show.value).toBe(true);
  });
});
