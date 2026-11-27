import { ErrorCode, type JoinToken } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import ProjectInviteDialog from "@/components/projects/ProjectInviteDialog.vue";
import { i18n } from "@/plugins/i18n";

const api = vi.hoisted(() => ({ createJoinToken: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock("@/api/projects.api", () => ({ projectsApi: api }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const token: JoinToken = {
  id: "t1",
  token: "raw-token",
  expiresAt: "2026-12-04T00:00:00.000Z",
  status: "active",
  createdAt: "2026-11-27T00:00:00.000Z",
};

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
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { render: () => null } },
      { path: "/join/:token", name: "project-join", component: { render: () => null } },
    ],
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const Host = defineComponent(
    () => () =>
      h(ProjectInviteDialog, {
        show: show.value,
        projectSlug: "acme",
        "onUpdate:show": (value: boolean) => {
          show.value = value;
        },
      }),
  );
  wrapper = mount(Host, {
    global: { plugins: [i18n, router, [VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  });
  show.value = true;
  await settle();
}

async function submit(): Promise<void> {
  await body().find("form").trigger("submit");
  await settle();
}

beforeEach(() => {
  show.value = false;
  api.createJoinToken.mockReset();
  toast.success.mockReset();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("ProjectInviteDialog", () => {
  it("creates a 7d token and shows its join URL", async () => {
    api.createJoinToken.mockResolvedValue(token);
    await openDialog();

    await submit();

    expect(api.createJoinToken).toHaveBeenCalledTimes(1);
    expect(api.createJoinToken).toHaveBeenCalledWith("acme", { duration: "7d" });
    const url = body().find(".project-invite-url input").element as HTMLInputElement;
    expect(url.value).toBe(`${globalThis.location.origin}/join/raw-token`);
    expect(toast.success).toHaveBeenCalledWith(i18n.global.t("projects.joinTokenCreated"));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["projects", "join-tokens", "acme"] });
  });

  it("copies the URL and confirms", async () => {
    api.createJoinToken.mockResolvedValue(token);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await openDialog();
    await submit();

    await body().find(".project-invite-copy").trigger("click");
    await settle();

    expect(writeText).toHaveBeenCalledWith(`${globalThis.location.origin}/join/raw-token`);
    expect(toast.success).toHaveBeenLastCalledWith(i18n.global.t("projects.copied"));
  });

  it("shows the translated error and no URL when create fails", async () => {
    api.createJoinToken.mockRejectedValue(problem(ErrorCode.PROJECT_INSUFFICIENT_ROLE, 403));
    await openDialog();

    await submit();

    expect(body().find(".project-invite-error").text()).toBe(
      i18n.global.t("errors.PROJECT_INSUFFICIENT_ROLE"),
    );
    expect(body().find(".project-invite-url").exists()).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("returns to the form when reopened", async () => {
    api.createJoinToken.mockResolvedValue(token);
    await openDialog();
    await submit();
    expect(body().find(".project-invite-url").exists()).toBe(true);

    show.value = false;
    await settle();
    show.value = true;
    await settle();

    expect(body().find(".project-invite-url").exists()).toBe(false);
    expect(body().find(".project-invite-submit").exists()).toBe(true);
  });
});
