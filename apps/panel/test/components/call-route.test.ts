import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import { useCallViewRoute } from "@/composables/useCallViewRoute";
import { router } from "@/router";
import { useAuthStore } from "@/stores/auth.store";

// Compiling the real sign-in pages on first navigation can outlast the test timeout on a busy machine.
const stub = vi.hoisted(() => ({ default: { render: () => null } }));

vi.mock("@/layouts/AuthLayout.vue", () => stub);
vi.mock("@/views/auth/LoginView.vue", () => stub);

describe("call route", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("redirects a signed-out visit to login", async () => {
    useAuthStore().sessionReady = true;

    await router.push("/calls/abc");

    expect(router.currentRoute.value.name).toBe("login");
    expect(router.currentRoute.value.query.redirect).toBe("/calls/abc");
  });

  it("serves a signed-in visit inside the app shell", () => {
    const resolved = router.resolve("/calls/abc");

    expect(resolved.name).toBe("call");
    expect(resolved.params.callId).toBe("abc");
    expect(resolved.matched).toHaveLength(2);
    expect(resolved.matched[0]!.path).toBe("/");
  });

  it("names the call only while its route is shown", async () => {
    const page = { render: () => h("div") };
    const memory = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", name: "dashboard", component: page },
        { path: "/calls/:callId", name: "call", component: page },
      ],
    });
    await memory.push("/");
    let shown!: ReturnType<typeof useCallViewRoute>["shownCallId"];
    mount(
      defineComponent({
        setup() {
          shown = useCallViewRoute().shownCallId;
          return () => h("div");
        },
      }),
      { global: { plugins: [memory] } },
    );
    expect(shown.value).toBeNull();

    await memory.push("/calls/c1");
    await flushPromises();

    expect(shown.value).toBe("c1");
  });
});
