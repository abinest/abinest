import { type Notification, type NotificationListPage } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, AxiosHeaders } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import { useMentionUnread } from "@/composables/useMentionUnread";
import { useNotificationUnread } from "@/composables/useNotificationUnread";

const inbox = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn() }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));

function notification(id: string): Notification {
  return {
    id,
    userId: "u1",
    type: "project.member_joined",
    title: "Joined",
    body: "",
    data: null,
    readAt: null,
    createdAt: "2026-05-01T10:00:00.000Z",
  };
}

function page(count: number, hasMore = false): NotificationListPage {
  return {
    data: Array.from({ length: count }, (_, index) => notification(`n${index}`)),
    nextCursor: hasMore ? "next" : null,
    hasMore,
  };
}

function notFound(): AxiosError {
  return new AxiosError("Not Found", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 404,
    statusText: "Not Found",
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
}

const composables = [
  ["useMentionUnread", useMentionUnread, { type: "message.mentioned" }],
  ["useNotificationUnread", useNotificationUnread, { excludeType: "message.mentioned" }],
] as const;

let wrapper: VueWrapper | undefined;

async function badgeOf(use: () => { badge: { value: string | null } }): Promise<string | null> {
  let badge: { value: string | null } | undefined;
  wrapper = mount(
    defineComponent({
      setup() {
        badge = use().badge;
        return () => h("div");
      },
    }),
    {
      global: {
        plugins: [
          [
            VueQueryPlugin,
            { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
          ],
        ] as never,
      },
    },
  );
  await flushPromises();
  return badge!.value;
}

describe.each(composables)("%s", (_name, use, filter) => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
  });

  it("requests the first unread page with its own filter", async () => {
    inbox.list.mockResolvedValue(page(0));

    await badgeOf(use);

    expect(inbox.list).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 10, unread: true, ...filter }),
    );
  });

  it("shows no count when the unread page is empty", async () => {
    inbox.list.mockResolvedValue(page(0));

    expect(await badgeOf(use)).toBeNull();
  });

  it("counts the unread rows on the first page", async () => {
    inbox.list.mockResolvedValue(page(3));

    expect(await badgeOf(use)).toBe("3");
  });

  it("shows that the first page is full when a further page exists", async () => {
    inbox.list.mockResolvedValue(page(10, true));

    expect(await badgeOf(use)).toBe("10+");
  });

  it("shows no count when the list responds with 404", async () => {
    inbox.list.mockRejectedValue(notFound());

    expect(await badgeOf(use)).toBeNull();
  });
});
