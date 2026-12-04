import { type Notification, type NotificationListPage } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NotificationsView from "@/components/layout/NotificationsView.vue";
import { i18n } from "@/plugins/i18n";

const inbox = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn() }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));

const stamp = "2026-05-01T10:00:00.000Z";

function notification(id: string, readAt: string | null = null): Notification {
  return {
    id,
    userId: "u1",
    type: "system.notice",
    title: `Notice ${id}`,
    body: "Stored body",
    data: null,
    readAt,
    createdAt: stamp,
  };
}

function page(data: Notification[], nextCursor: string | null = null): NotificationListPage {
  return { data, nextCursor, hasMore: nextCursor !== null };
}

function problem(status: number, code: string): AxiosError {
  const response = {
    status,
    data: { type: "about:blank", title: code, status, code, detail: code, traceId: "trace-1" },
  } as AxiosResponse;
  return new AxiosError(code, undefined, undefined, undefined, response);
}

const store = { unread: [] as Notification[], read: [] as Notification[] };

function serveStore(): void {
  inbox.list.mockImplementation(({ unread }: { unread: boolean }) =>
    Promise.resolve(page([...(unread ? store.unread : store.read)])),
  );
}

let wrapper: VueWrapper | undefined;
let queryClient: QueryClient;

async function render(): Promise<VueWrapper> {
  wrapper = mount(NotificationsView, {
    global: { plugins: [i18n, [VueQueryPlugin, { queryClient }]] as never },
  });
  await flushPromises();
  return wrapper;
}

async function settle(): Promise<void> {
  // vue-query publishes results on a timer, one tick after the request resolves.
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

const activeTab = () => wrapper!.get(".n-tabs-tab--active").attributes("data-name");
const titles = () => wrapper!.findAll(".notification-title").map((title) => title.text());

async function pickTab(name: "unread" | "read"): Promise<void> {
  await wrapper!.get(`.n-tabs-tab[data-name="${name}"]`).trigger("click");
  await settle();
}

beforeEach(() => {
  vi.resetAllMocks();
  i18n.global.locale.value = "en";
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  store.unread = [notification("1")];
  store.read = [notification("2", stamp)];
  serveStore();
  inbox.markRead.mockImplementation((id: string) => {
    store.unread = store.unread.filter((row) => row.id !== id);
    store.read = [notification(id, stamp), ...store.read];
    return Promise.resolve(notification(id, stamp));
  });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("NotificationsView lists", () => {
  it("excludes mentions from both tabs", async () => {
    await render();
    await settle();

    const requests = inbox.list.mock.calls.map(([params]) => params);
    expect(new Set(requests.map((params) => params.unread))).toEqual(new Set([true, false]));
    for (const params of requests) {
      expect(params.excludeType).toBe("message.mentioned");
      expect(params.type).toBeUndefined();
      expect(params.limit).toBe(10);
    }
  });

  it("does nothing when a row is activated and never shows the body", async () => {
    await render();
    await settle();

    await wrapper!.get(".notification-row").trigger("click");

    expect(wrapper!.find(".notification-row button.notification-eye").exists()).toBe(true);
    expect(wrapper!.find(".notification-content button, .notification-content a").exists()).toBe(
      false,
    );
    expect(inbox.markRead).not.toHaveBeenCalled();
    expect(wrapper!.text()).not.toContain("Stored body");
  });

  it("shows no eye on read rows", async () => {
    await render();
    await settle();

    await pickTab("read");

    expect(titles()).toEqual(["Notice 2"]);
    expect(wrapper!.find(".notification-eye").exists()).toBe(false);
  });

  it("appends the next page of the open tab and then hides the control", async () => {
    inbox.list.mockImplementation(({ unread, cursor }: { unread: boolean; cursor?: string }) => {
      if (!unread) {
        return Promise.resolve(page([]));
      }
      return Promise.resolve(
        cursor ? page([notification("2")]) : page([notification("1")], "next"),
      );
    });
    await render();
    await settle();

    await wrapper!.get(".notification-more").trigger("click");
    await settle();

    expect(titles()).toEqual(["Notice 1", "Notice 2"]);
    expect(wrapper!.find(".notification-more").exists()).toBe(false);
  });

  it("keeps the row and shows the message when the eye fails", async () => {
    inbox.markRead.mockRejectedValue(problem(404, "NOTIFICATION_NOT_FOUND"));
    await render();
    await settle();

    await wrapper!.get(".notification-eye").trigger("click");
    await settle();

    expect(titles()).toEqual(["Notice 1"]);
    expect(wrapper!.text()).toContain(i18n.global.t("errors.NOTIFICATION_NOT_FOUND"));
  });

  it("shows the empty state when the list responds with 404", async () => {
    inbox.list.mockRejectedValue(problem(404, "NOT_FOUND"));

    await render();
    await settle();

    expect(wrapper!.text()).toContain("No read notifications.");
  });

  it("shows the localized message when the list fails", async () => {
    inbox.list.mockRejectedValue(problem(403, "FORBIDDEN"));

    await render();
    await settle();

    expect(activeTab()).toBe("unread");
    expect(wrapper!.text()).toContain(i18n.global.t("errors.FORBIDDEN"));
  });
});

describe("NotificationsView tab choice", () => {
  it("opens Unread when something is unread", async () => {
    await render();
    await settle();

    expect(activeTab()).toBe("unread");
    expect(titles()).toEqual(["Notice 1"]);
  });

  it("opens Read when only mentions are unread", async () => {
    // The server leaves mentions out of this filter, so the unread page is empty.
    store.unread = [];

    await render();
    await settle();

    expect(activeTab()).toBe("read");
    expect(titles()).toEqual(["Notice 2"]);
  });

  it("opens Read with its empty state when both lists are empty", async () => {
    store.unread = [];
    store.read = [];

    await render();
    await settle();

    expect(activeTab()).toBe("read");
    expect(wrapper!.text()).toContain("No read notifications.");
  });

  it("stays on Unread after the last unread row is marked read", async () => {
    await render();
    await settle();

    await wrapper!.get(".notification-eye").trigger("click");
    await settle();

    expect(inbox.markRead).toHaveBeenCalledWith("1");
    expect(activeTab()).toBe("unread");
    expect(wrapper!.text()).toContain("No unread notifications.");
  });

  it("does not choose again when the list refreshes", async () => {
    store.unread = [];
    await render();
    await settle();
    store.unread = [notification("3")];

    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    await settle();

    expect(activeTab()).toBe("read");
  });

  it("chooses again on the next mount", async () => {
    await render();
    await settle();
    await pickTab("read");
    wrapper!.unmount();

    await render();
    await settle();

    expect(activeTab()).toBe("unread");
  });

  it("chooses from the refreshed list, not from the cached one", async () => {
    await render();
    await settle();
    wrapper!.unmount();
    store.unread = [];

    await render();
    await settle();

    expect(activeTab()).toBe("read");
  });

  it("keeps a tab picked before the unread list settles", async () => {
    let finish: (() => void) | undefined;
    inbox.list.mockImplementation(({ unread }: { unread: boolean }) => {
      if (!unread) {
        return Promise.resolve(page([]));
      }
      return new Promise((resolve) => {
        finish = () => resolve(page([notification("1")]));
      });
    });
    await render();

    await pickTab("read");
    finish!();
    await settle();

    expect(activeTab()).toBe("read");
  });
});
