import { type NotificationListPage } from "@abinest/contracts";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { queryPlugin } from "./helpers";

import ActivityRail from "@/components/layout/directory/ActivityRail.vue";
import { useSidebarView } from "@/composables/useSidebarView";
import { i18n } from "@/plugins/i18n";

const inbox = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn() }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));

function unreadPage(count: number, hasMore = false): NotificationListPage {
  return {
    data: Array.from({ length: count }, (_, index) => ({
      id: `n${index}`,
      userId: "u1",
      type: "message.mentioned",
      title: "Title",
      body: "",
      data: null,
      readAt: null,
      createdAt: "2026-05-01T10:00:00.000Z",
    })),
    nextCursor: hasMore ? "next" : null,
    hasMore,
  };
}

let wrapper: VueWrapper | undefined;
let router: Router;

async function render(): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: { render: () => null } }],
  });
  await router.push("/");
  wrapper = mount(ActivityRail, {
    props: { idBase: "side" },
    global: { plugins: [i18n, router, queryPlugin()] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

const tab = (view: string) => wrapper!.get<HTMLButtonElement>(`[data-view="${view}"]`);

const selected = () =>
  wrapper!
    .findAll('[role="tab"][aria-selected="true"]')
    .map((item) => item.attributes("data-view"));

describe("ActivityRail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    useSidebarView().select("directory");
    i18n.global.locale.value = "en";
    inbox.list.mockResolvedValue(unreadPage(0));
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  it("is a vertical tab list of Directory, Mentions and Notifications", async () => {
    await render();

    const list = wrapper!.get('[role="tablist"]');
    expect(list.attributes("aria-orientation")).toBe("vertical");
    expect(wrapper!.findAll('[role="tab"]').map((item) => item.attributes("aria-label"))).toEqual([
      "Directory",
      "Mentions",
      "Notifications",
    ]);
  });

  it("names each item with the same localized label and tooltip", async () => {
    i18n.global.locale.value = "tr";

    await render();

    expect(tab("notifications").attributes("aria-label")).toBe("Bildirimler");
    expect(tab("notifications").attributes("title")).toBe("Bildirimler");
  });

  it("selects the clicked view without changing the route", async () => {
    await render();
    const push = vi.spyOn(router, "push");

    await tab("mentions").trigger("click");

    expect(selected()).toEqual(["mentions"]);
    expect(useSidebarView().view.value).toBe("mentions");
    expect(push).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/");
  });

  it("keeps the active view when its item is activated again", async () => {
    await render();

    await tab("directory").trigger("click");

    expect(selected()).toEqual(["directory"]);
  });

  it("puts only the active item in the tab order", async () => {
    await render();

    await tab("notifications").trigger("click");

    expect(wrapper!.findAll('[role="tab"]').map((item) => item.attributes("tabindex"))).toEqual([
      "-1",
      "-1",
      "0",
    ]);
  });

  it.each([
    ["directory", "ArrowDown", "mentions"],
    ["mentions", "ArrowUp", "directory"],
    ["notifications", "ArrowDown", "directory"],
    ["directory", "ArrowUp", "notifications"],
  ])("moves focus from %s with %s to %s without selecting", async (from, key, to) => {
    await render();
    tab(from).element.focus();

    await tab(from).trigger("keydown", { key });
    await nextTick();

    expect(document.activeElement).toBe(tab(to).element);
    expect(selected()).toEqual(["directory"]);
  });

  it("uses native buttons, so Enter and Space select", async () => {
    await render();

    for (const item of wrapper!.findAll('[role="tab"]')) {
      expect(item.element.tagName).toBe("BUTTON");
      expect(item.attributes("type")).toBe("button");
    }
  });

  it("badges Mentions and Notifications with their unread page counts", async () => {
    inbox.list.mockImplementation(({ type }: { type?: string }) =>
      Promise.resolve(type ? unreadPage(3) : unreadPage(10, true)),
    );

    await render();

    expect(tab("mentions").get(".activity-rail-count").text()).toBe("3");
    expect(tab("notifications").get(".activity-rail-count").text()).toBe("10+");
    expect(tab("directory").find(".activity-rail-count").exists()).toBe(false);
  });

  it("shows no count when nothing is unread", async () => {
    await render();

    expect(wrapper!.find(".activity-rail-count").exists()).toBe(false);
  });
});
