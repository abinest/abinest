import { type AdminUser } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";

import { i18n } from "@/plugins/i18n";
import UserDetailView from "@/views/users/UserDetailView.vue";

const api = vi.hoisted(() => ({ get: vi.fn(), verifyEmail: vi.fn(), update: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/api/users.api", () => ({ usersApi: api }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const user = (emailVerified: boolean): AdminUser => ({
  id: "u2",
  email: "ada@example.com",
  name: "Ada",
  role: "USER",
  emailVerified,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

let wrapper: VueWrapper | undefined;

async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

async function open(initial: AdminUser) {
  api.get.mockResolvedValue(initial);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/users", name: "users", component: { render: () => null } },
      { path: "/users/:id", name: "user-detail", component: UserDetailView },
    ],
  });
  await router.push("/users/u2");
  const pinia = createPinia();
  setActivePinia(pinia);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(UserDetailView, {
    global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await settle();
}

const markButton = () => wrapper!.find(".user-detail-verify");

beforeEach(() => {
  vi.resetAllMocks();
  i18n.global.locale.value = "en";
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("user detail email verification", () => {
  it("offers Mark as verified for an unverified user", async () => {
    await open(user(false));

    expect(wrapper!.text()).toContain("Unverified");
    expect(markButton().text()).toBe("Mark as verified");
  });

  it("offers nothing for a verified user, and no way to undo it", async () => {
    await open(user(true));

    expect(wrapper!.text()).toContain("Verified");
    expect(markButton().exists()).toBe(false);
    expect(wrapper!.text()).not.toMatch(/mark as unverified/i);
  });

  it("marks the user as verified and shows it", async () => {
    await open(user(false));
    api.verifyEmail.mockResolvedValue(user(true));
    api.get.mockResolvedValue(user(true));

    await markButton().trigger("click");
    await settle();

    expect(api.verifyEmail).toHaveBeenCalledWith("u2");
    expect(toast.success).toHaveBeenCalledWith("Email marked as verified.");
    expect(markButton().exists()).toBe(false);
    expect(wrapper!.text()).toContain("Verified");
  });

  it("shows the translated message when the write fails", async () => {
    await open(user(false));
    const failure = new AxiosError("rejected");
    // Test double: the panel reads only the status and the problem body.
    failure.response = {
      status: 404,
      data: { type: "about:blank", title: "x", status: 404, code: "USER_NOT_FOUND", traceId: "t1" },
    } as AxiosResponse;
    api.verifyEmail.mockRejectedValue(failure);

    await markButton().trigger("click");
    await settle();

    expect(wrapper!.text()).toContain("User not found");
    expect(markButton().exists()).toBe(true);
  });
});
