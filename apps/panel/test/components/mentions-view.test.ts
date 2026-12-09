import { type Directory, type Notification, type NotificationListPage } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import MentionsView from "@/components/layout/MentionsView.vue";
import { useNotificationNavError } from "@/composables/useNotificationNavError";
import { i18n } from "@/plugins/i18n";

const inbox = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn() }));
const rooms = vi.hoisted(() => ({ directory: vi.fn() }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));
vi.mock("@/api/rooms.api", () => ({ roomsApi: rooms }));

const stamp = "2026-05-01T10:00:00.000Z";

const directory: Directory = {
  projects: [
    {
      id: "p1",
      name: "Apollo",
      slug: "apollo",
      membershipRole: "MEMBER",
      workspaces: [
        {
          id: "w1",
          name: "Design",
          slug: "design",
          position: 0,
          rooms: [
            {
              id: "r1",
              name: "sketches",
              slug: "sketches",
              kind: "CHAT",
              plugin: null,
              position: 0,
              archivedAt: null,
              unreadCount: 0,
              lastReadSequence: 0,
              mutedAt: null,
              createdAt: stamp,
              updatedAt: stamp,
            },
          ],
        },
      ],
    },
  ],
  directRooms: [],
};

function mention(id: string, overrides: Partial<Notification> = {}): Notification {
  return {
    id,
    userId: "u1",
    type: "message.mentioned",
    title: `Mention ${id}`,
    body: "",
    data: { roomId: "r1", messageId: `m-${id}` },
    readAt: null,
    createdAt: stamp,
    ...overrides,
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

/** Serves `rows` as the mixed list and nothing to the badge's unread request. */
function serve(...rows: Notification[]): void {
  inbox.list.mockImplementation(({ unread }: { unread?: boolean }) =>
    Promise.resolve(page(unread ? [] : rows)),
  );
}

const listRequests = () =>
  inbox.list.mock.calls.map(([params]) => params).filter((params) => params.unread === undefined);

let wrapper: VueWrapper | undefined;
let router: Router;
let queryClient: QueryClient;

async function render(): Promise<VueWrapper> {
  const empty = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: empty },
      { path: "/rooms/:roomId", name: "rooms", component: empty },
      { path: "/rooms/:roomId/messages/:messageId", name: "room-message", component: empty },
    ],
  });
  await router.push("/");
  return remount();
}

async function remount(): Promise<VueWrapper> {
  wrapper = mount(MentionsView, {
    global: { plugins: [i18n, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await flushPromises();
  return wrapper;
}

const rows = () => wrapper!.findAll(".mention-row");
const rowButton = (index: number) => rows()[index]!.get(".mention-row-main");
const current = () =>
  rows().map((row) => row.get(".mention-row-main").attributes("aria-current") ?? null);

async function activate(index: number): Promise<void> {
  await rowButton(index).trigger("click");
  await flushPromises();
}

describe("MentionsView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    i18n.global.locale.value = "en";
    useNotificationNavError().navError.value = null;
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    rooms.directory.mockResolvedValue(directory);
    inbox.markRead.mockImplementation((id: string) =>
      Promise.resolve(mention(id, { readAt: stamp })),
    );
    serve(mention("1"), mention("2", { readAt: stamp }));
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  it("requests read and unread mentions together", async () => {
    await render();

    expect(listRequests()).toEqual([{ cursor: undefined, type: "message.mentioned", limit: 10 }]);
    expect(rows()).toHaveLength(2);
    expect(rows()[0]!.text()).toContain("#sketches");
  });

  it("requests the list again on every mount", async () => {
    await render();
    wrapper!.unmount();

    await remount();

    expect(listRequests()).toHaveLength(2);
  });

  it("appends the next page from the more control and then hides it", async () => {
    inbox.list.mockImplementation(({ unread, cursor }: { unread?: boolean; cursor?: string }) => {
      if (unread) {
        return Promise.resolve(page([]));
      }
      return Promise.resolve(cursor ? page([mention("2")]) : page([mention("1")], "next"));
    });
    await render();

    await wrapper!.get(".mention-more").trigger("click");
    await flushPromises();

    expect(rows().map((row) => row.get(".mention-title").text())).toEqual([
      "Mention 1",
      "Mention 2",
    ]);
    expect(wrapper!.find(".mention-more").exists()).toBe(false);
  });

  it("shows the empty state when the list responds with 404", async () => {
    inbox.list.mockRejectedValue(problem(404, "NOT_FOUND"));

    await render();

    expect(wrapper!.text()).toContain("No mentions.");
    expect(rows()).toHaveLength(0);
  });

  it("shows the localized message when the list fails", async () => {
    inbox.list.mockRejectedValue(problem(403, "FORBIDDEN"));

    await render();

    expect(wrapper!.text()).toContain(i18n.global.t("errors.FORBIDDEN"));
  });

  it("marks a row read from the eye without navigating", async () => {
    await render();
    expect(rows()[1]!.find(".mention-eye").exists()).toBe(false);

    await rows()[0]!.get(".mention-eye").trigger("click");
    await flushPromises();

    expect(inbox.markRead).toHaveBeenCalledWith("1");
    expect(router.currentRoute.value.fullPath).toBe("/");
  });

  it("keeps the row and shows the message when the eye fails", async () => {
    inbox.markRead.mockRejectedValue(problem(404, "NOTIFICATION_NOT_FOUND"));
    await render();

    await rows()[0]!.get(".mention-eye").trigger("click");
    await flushPromises();

    expect(rows()[0]!.find(".mention-eye").exists()).toBe(true);
    expect(wrapper!.text()).toContain(i18n.global.t("errors.NOTIFICATION_NOT_FOUND"));
  });

  it("opens one permalink after another while it stays mounted", async () => {
    await render();

    await activate(0);
    expect(router.currentRoute.value.fullPath).toBe("/rooms/r1/messages/m-1");
    expect(current()).toEqual(["true", null]);

    await activate(1);
    expect(router.currentRoute.value.fullPath).toBe("/rooms/r1/messages/m-2");
    expect(current()).toEqual([null, "true"]);

    expect(wrapper!.emitted("navigate")).toHaveLength(2);
    expect(inbox.markRead.mock.calls).toEqual([["1"]]);
  });

  it("clears the selection when the route leaves the permalink", async () => {
    await render();
    await activate(0);

    await router.push("/rooms/r1");
    await flushPromises();

    expect(current()).toEqual([null, null]);
    expect(wrapper!.find(".mention-row--selected").exists()).toBe(false);
  });

  it("stays on the route for a row without a message id", async () => {
    serve(mention("1", { data: { roomId: "r1" } }));
    await render();

    await activate(0);

    expect(router.currentRoute.value.fullPath).toBe("/");
    expect(wrapper!.emitted("navigate")).toBeUndefined();
    expect(inbox.markRead).not.toHaveBeenCalled();
  });

  it("opens the permalink and carries the error when marking fails", async () => {
    inbox.markRead.mockRejectedValue(problem(404, "NOTIFICATION_NOT_FOUND"));
    await render();

    await activate(0);

    expect(router.currentRoute.value.fullPath).toBe("/rooms/r1/messages/m-1");
    expect(useNotificationNavError().navError.value).toBe(
      i18n.global.t("errors.NOTIFICATION_NOT_FOUND"),
    );
  });

  it("lets the latest activation win over a slow mark", async () => {
    let finishMark: (() => void) | undefined;
    inbox.markRead.mockImplementation(
      (id: string) =>
        new Promise((resolve) => {
          finishMark = () => resolve(mention(id, { readAt: stamp }));
        }),
    );
    await render();

    await activate(0);
    await activate(1);
    finishMark!();
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe("/rooms/r1/messages/m-2");
  });
});
