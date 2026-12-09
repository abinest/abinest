import { type Directory, type Message, type Room } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { endedCall, groupCall } from "./call-fixtures";

import DirectoryTree from "@/components/layout/DirectoryTree.vue";
import MentionsView from "@/components/layout/MentionsView.vue";
import NewChatDialog from "@/components/layout/NewChatDialog.vue";
import ShellSpotlightSearch from "@/components/layout/ShellSpotlightSearch.vue";
import MessageStream from "@/components/rooms/MessageStream.vue";
import RoomRosterDrawer from "@/components/rooms/RoomRosterDrawer.vue";
import SystemMessageRow from "@/components/rooms/SystemMessageRow.vue";
import { useShellSearch } from "@/composables/useShellSearch";
import { patchDirectories } from "@/lib/directory-cache";
import { applyRoomMute } from "@/lib/room-mute";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";
import RoomView from "@/views/rooms/RoomView.vue";

const socket = vi.hoisted(() => ({ subscribeRoom: vi.fn(), unsubscribeRoom: vi.fn() }));
const rooms = vi.hoisted(() => ({
  get: vi.fn(),
  directory: vi.fn(),
  createGroup: vi.fn(),
  openPrivate: vi.fn(),
  renameGroup: vi.fn(),
  addParticipant: vi.fn(),
  removeParticipant: vi.fn(),
  markRead: vi.fn(),
  markHidden: vi.fn(),
}));
const inbox = vi.hoisted(() => ({ list: vi.fn() }));
const search = vi.hoisted(() => ({ search: vi.fn() }));
const messages = vi.hoisted(() => ({ list: vi.fn() }));
const people = vi.hoisted(() => ({ search: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/api/rooms.api", () => ({ roomsApi: rooms }));
vi.mock("@/composables/useRealtimeSocket", async (original) => ({
  ...(await original<object>()),
  ...socket,
}));
vi.mock("@/composables/useNotificationNavError", () => ({
  useNotificationNavError: () => ({ navError: null }),
}));
vi.mock("@/api/messages.api", () => ({ messagesApi: messages }));
vi.mock("@/api/people.api", () => ({ peopleApi: people }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));
vi.mock("@/api/search.api", () => ({ searchApi: search }));
vi.mock("@/router", () => ({ isRoomRouteName: () => false }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params);
const body = () => new DOMWrapper(document.body);
const stamp = "2026-05-01T10:00:00.000Z";

function author(id: string, name: string) {
  return { id, email: `${id}@example.com`, name, avatarUpdatedAt: null };
}

const ada = author("ada", "Ada");
const bora = author("bora", "Bora");
const cem = author("cem", "Cem");

function groupRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: "group-1",
    name: "Bora, Cem",
    customName: null,
    slug: "group",
    kind: "GROUP",
    plugin: null,
    workspaceId: null,
    projectSlug: null,
    archivedAt: null,
    hiddenAt: null,
    lastReadAt: null,
    unreadCount: 0,
    lastReadSequence: 0,
    lastMessageSequence: 0,
    mutedAt: null,
    leftAt: null,
    otherUser: null,
    participants: [ada, bora, cem].map(({ id, ...person }) => ({ userId: id, ...person })),
    createdAt: stamp,
    updatedAt: stamp,
    ...overrides,
  };
}

function message(sequence: number, overrides: Partial<Message> = {}): Message {
  return {
    id: `m-${sequence}`,
    roomId: "group-1",
    parentId: null,
    title: "",
    body: `body ${sequence}`,
    sequence,
    lastActivityAt: stamp,
    kind: "USER",
    systemEvent: null,
    author: bora,
    subject: null,
    call: null,
    mentions: [],
    replyTo: null,
    attachments: [],
    createdAt: stamp,
    updatedAt: stamp,
    editedAt: null,
    embeds: [],
    ...overrides,
  };
}

let wrapper: VueWrapper | undefined;
let router: Router;
let queryClient: QueryClient;

async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

async function mountInApp(
  component: Component,
  props: Record<string, unknown>,
  stubs: Record<string, boolean> = {},
): Promise<VueWrapper> {
  const empty = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: empty },
      { path: "/rooms/:roomId", name: "rooms", component: empty },
      { path: "/rooms/:roomId/messages/:messageId", name: "room-message", component: empty },
      { path: "/profile", name: "profile", component: empty },
    ],
  });
  await router.push("/rooms/group-1");
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().user = { ...ada, role: "USER" } as never;
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(defineComponent({ render: () => h(component, props) }), {
    global: {
      plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]],
      stubs: { PersonHotspot: false, PresenceIndicator: true, ...stubs },
    },
    attachTo: document.body,
  });
  await settle();
  return wrapper;
}

async function click(selector: string): Promise<void> {
  await body().get(selector).trigger("click");
  await settle();
}

async function pick(name: string): Promise<void> {
  const result = body()
    .findAll(".people-picker-result")
    .find((node) => node.text().includes(name));
  if (!result) {
    throw new Error(`No result ${name}`);
  }
  await result.trigger("click");
  await settle();
}

beforeEach(() => {
  vi.resetAllMocks();
  rooms.directory.mockResolvedValue({ projects: [], directRooms: [] });
  rooms.markRead.mockResolvedValue(groupRoom());
  people.search.mockResolvedValue({
    data: [bora, cem, author("deniz", "Deniz")],
  });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("Direct section", () => {
  it("lists groups between private chats in response order without a groups heading", async () => {
    const cursor = {
      hiddenAt: null,
      lastReadAt: null,
      unreadCount: 0,
      lastReadSequence: 0,
      mutedAt: null,
      leftAt: null,
    };
    const directory: Directory = {
      projects: [],
      directRooms: [
        { id: "p-1", kind: "PRIVATE", ...cursor, otherUser: bora, participants: [ada, bora] },
        {
          id: "g-1",
          kind: "GROUP",
          name: "Sprint",
          customName: "Sprint",
          slug: "sprint",
          ...cursor,
          participants: [ada, bora, cem],
        },
        { id: "p-2", kind: "PRIVATE", ...cursor, otherUser: cem, participants: [ada, cem] },
        {
          id: "g-hidden",
          kind: "GROUP",
          name: "Hidden",
          customName: "Hidden",
          slug: "hidden",
          ...cursor,
          hiddenAt: stamp,
          participants: [ada],
        },
      ],
    };
    rooms.directory.mockResolvedValue(directory);

    const tree = await mountInApp(
      DirectoryTree,
      { showArchived: false },
      { DirectPrivateSearch: true },
    );

    expect(tree.findAll(".directory-private-entry").map((row) => row.text())).toEqual([
      "Bora",
      "Sprint",
      "Cem",
    ]);
    expect(tree.find(".directory-groups").exists()).toBe(false);
  });

  it("marks only the active group that has a live call, until the call ends", async () => {
    const group = (id: string, name: string, leftAt: string | null) => ({
      id,
      kind: "GROUP",
      name,
      customName: name,
      slug: id,
      hiddenAt: null,
      lastReadAt: null,
      unreadCount: 0,
      lastReadSequence: 0,
      mutedAt: null,
      leftAt,
      participants: [ada],
    });
    rooms.directory.mockResolvedValue({
      projects: [],
      directRooms: [
        group("room-g", "Sprint", null),
        group("g-quiet", "Quiet", null),
        group("g-left", "Former", stamp),
      ],
    });
    const tree = await mountInApp(
      DirectoryTree,
      { showArchived: false },
      { DirectPrivateSearch: true },
    );
    const marked = () =>
      tree
        .findAll(".directory-private-entry")
        .filter((row) => row.find(".directory-live-call").exists())
        .map((row) => row.text());

    expect(marked()).toEqual([]);

    useCallStore().apply(groupCall([["bora", "JOINED"]]));
    useCallStore().apply({ ...groupCall([["bora", "JOINED"]]), id: "g2", roomId: "g-left" });
    await settle();

    expect(marked()).toEqual(["Sprint"]);
    for (const locale of ["en", "tr"] as const) {
      i18n.global.locale.value = locale;
      await settle();
      expect(tree.get(".directory-live-call").attributes("aria-label")).toBe(t("calls.inProgress"));
    }
    i18n.global.locale.value = "en";

    useCallStore().apply({ ...endedCall("g", "COMPLETED"), roomId: "room-g", roomKind: "GROUP" });
    await settle();

    expect(marked()).toEqual([]);
  });
});

describe("NewChatDialog", () => {
  const search = () => body().get(".new-chat-search input");
  const submit = () => body().get(".new-chat-submit");

  async function openAndSearch(): Promise<void> {
    await mountInApp(NewChatDialog, { show: true });
    await search().setValue("de");
    await new Promise((resolve) => setTimeout(resolve, 250));
    await settle();
  }

  function personRow(name: string) {
    const row = body()
      .findAll(".new-chat-row")
      .find((node) => node.text().includes(name));
    if (!row) {
      throw new Error(`No result ${name}`);
    }
    return row;
  }

  async function tick(name: string): Promise<void> {
    await personRow(name).get(".new-chat-check").trigger("click");
    await settle();
  }

  async function press(key: string, init: KeyboardEventInit = {}): Promise<void> {
    await search().trigger("keydown", { key, ...init });
    await settle();
  }

  it("suggests direct peers and group members once, without the caller", async () => {
    const cursor = {
      hiddenAt: null,
      lastReadAt: null,
      unreadCount: 0,
      lastReadSequence: 0,
      mutedAt: null,
      leftAt: null,
    };
    rooms.directory.mockResolvedValue({
      projects: [],
      directRooms: [
        {
          id: "g-1",
          kind: "GROUP",
          name: "Sprint",
          customName: "Sprint",
          slug: "sprint",
          ...cursor,
          participants: [ada, bora, cem],
        },
        { id: "p-1", kind: "PRIVATE", ...cursor, otherUser: cem, participants: [ada, cem] },
      ],
    });

    await mountInApp(NewChatDialog, { show: true });

    expect(
      body()
        .findAll(".new-chat-name")
        .map((node) => node.text()),
    ).toEqual(["Cem", "Bora"]);
    expect(people.search).not.toHaveBeenCalled();
  });

  it("opens a chat from the keyboard", async () => {
    rooms.openPrivate.mockResolvedValue(groupRoom({ id: "private-9", kind: "PRIVATE" }));
    await openAndSearch();

    await press("ArrowDown");
    await press("Enter");

    expect(rooms.openPrivate).toHaveBeenCalledWith("cem");
    expect(router.currentRoute.value.params.roomId).toBe("private-9");
  });

  it("collects people instead of opening a chat once one is selected", async () => {
    await openAndSearch();

    await press("Enter", { shiftKey: true });
    await search().setValue("de");
    await new Promise((resolve) => setTimeout(resolve, 250));
    await settle();
    await personRow("Cem").get(".new-chat-person").trigger("click");
    await settle();

    expect(rooms.openPrivate).not.toHaveBeenCalled();
    expect(submit().text()).toBe(t("groups.create"));
    expect(body().get(".new-chat-group-name input").attributes("placeholder")).toBe("Bora, Cem");
  });

  it("offers a one-to-one chat while only one person is selected", async () => {
    await openAndSearch();

    await tick("Cem");

    expect(submit().text()).toBe(t("newChat.openChat"));
    expect(body().find(".new-chat-group-name").exists()).toBe(false);
  });

  it("creates an unnamed group without sending a name and opens it", async () => {
    rooms.createGroup.mockResolvedValue(groupRoom({ id: "group-9" }));
    await openAndSearch();
    await tick("Bora");
    await tick("Cem");

    await click(".new-chat-submit");

    expect(rooms.createGroup).toHaveBeenCalledWith({ userIds: ["bora", "cem"] });
    expect(router.currentRoute.value.params.roomId).toBe("group-9");
  });

  it("keeps the dialog open and shows the error code text on failure", async () => {
    const response = {
      status: 404,
      data: {
        type: "about:blank",
        title: "Not found",
        status: 404,
        code: "USER_NOT_FOUND",
        detail: "User not found.",
        traceId: "trace-1",
      },
    } as AxiosResponse;
    rooms.createGroup.mockRejectedValue(
      new AxiosError("nope", undefined, undefined, undefined, response),
    );
    await openAndSearch();
    await tick("Bora");
    await tick("Cem");

    await click(".new-chat-submit");

    expect(body().find(".new-chat-modal").exists()).toBe(true);
    expect(body().get(".new-chat-modal").text()).toContain(t("errors.USER_NOT_FOUND"));
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("group roster drawer", () => {
  async function confirm(): Promise<void> {
    const buttons = body().findAll(".n-popconfirm__action button");
    await buttons.at(-1)?.trigger("click");
    await settle();
  }

  it("offers remove for others and leave on the caller's row", async () => {
    await mountInApp(RoomRosterDrawer, { room: groupRoom(), show: true });

    expect(body().findAll(".room-roster-remove")).toHaveLength(2);
    expect(body().findAll(".room-roster-leave")).toHaveLength(1);
    expect(body().text()).not.toContain("Owner");
  });

  it("stays read-only for an announcement room", async () => {
    await mountInApp(RoomRosterDrawer, {
      room: groupRoom({ kind: "ANNOUNCEMENT", name: "News" }),
      show: true,
    });

    expect(body().find(".room-roster-manage").exists()).toBe(false);
    expect(body().find(".room-roster-remove").exists()).toBe(false);
    expect(body().find(".room-roster-leave").exists()).toBe(false);
  });

  it("adds a person who is not yet a participant", async () => {
    rooms.addParticipant.mockResolvedValue(groupRoom());
    await mountInApp(RoomRosterDrawer, { room: groupRoom(), show: true });
    await click(".group-add-toggle");
    await body().get(".people-picker input").setValue("de");
    await settle();

    expect(body().findAll(".people-picker-result")).toHaveLength(1);
    await pick("Deniz");

    expect(rooms.addParticipant).toHaveBeenCalledWith("group-1", "deniz");
  });

  it("leaves after confirmation and stays on the group", async () => {
    rooms.removeParticipant.mockResolvedValue(undefined);
    await mountInApp(RoomRosterDrawer, { room: groupRoom(), show: true });

    await click(".room-roster-leave");
    expect(rooms.removeParticipant).not.toHaveBeenCalled();
    await confirm();

    expect(rooms.removeParticipant).toHaveBeenCalledWith("group-1", "ada");
    expect(router.currentRoute.value.fullPath).toBe("/rooms/group-1");
    expect(toast.success).toHaveBeenCalledWith(t("rooms.leftGroup"));
  });

  it("clears a custom name with null", async () => {
    rooms.renameGroup.mockResolvedValue(groupRoom());
    await mountInApp(RoomRosterDrawer, {
      room: groupRoom({ name: "Release", customName: "Release" }),
      show: true,
    });
    const input = body().get(".group-name-form input");
    expect(input.attributes("placeholder")).toBe("Bora, Cem");

    await input.setValue("");
    await body().get(".group-name-form").trigger("submit");
    await settle();

    expect(rooms.renameGroup).toHaveBeenCalledWith("group-1", { name: null });
  });
});

describe("system messages", () => {
  function row(event: string, extras: Record<string, unknown> = {}) {
    return mountInApp(SystemMessageRow, {
      event,
      actor: ada,
      subject: null,
      body: "",
      time: "10:00",
      ...extras,
    });
  }

  it("names the current actor and subject", async () => {
    const mounted = await row("PARTICIPANT_ADDED", { subject: cem });

    expect(mounted.get(".system-message-text").text()).toBe("Ada added Cem");
  });

  it("uses the former member label for a deleted subject", async () => {
    const mounted = await row("PARTICIPANT_REMOVED");

    expect(mounted.get(".system-message-text").text()).toBe(
      `Ada removed ${t("rooms.system.formerMember")}`,
    );
  });

  it("describes a cleared name", async () => {
    const mounted = await row("GROUP_RENAMED");

    expect(mounted.get(".system-message-text").text()).toBe("Ada removed the group name");
  });

  it("renders as a bare row that breaks the author run", async () => {
    messages.list.mockResolvedValue({
      data: [
        message(3),
        message(2, {
          body: "",
          kind: "SYSTEM",
          systemEvent: "PARTICIPANT_ADDED",
          subject: cem,
        }),
        message(1),
      ],
      nextCursor: null,
      hasMore: false,
    });

    const stream = await mountInApp(
      MessageStream,
      { roomId: "group-1", roomKind: "GROUP" },
      { MessageComposer: true, MessageBody: true, MessageAttachments: true },
    );

    const system = stream.get(".system-message-row");
    expect(system.text()).toContain("Bora added Cem");
    expect(system.find("button").exists()).toBe(false);
    expect(system.find(".person-avatar").exists()).toBe(false);
    expect(system.attributes("data-message-id")).toBe("m-2");
    expect(stream.findAll(".message-author")).toHaveLength(2);
  });

  it.each([
    ["bora", "Incoming voice call from Bora"],
    ["ada", "Outgoing voice call"],
  ])(
    "words a call in the stream from the signed-in side when %s called",
    async (callerId, text) => {
      messages.list.mockResolvedValue({
        data: [
          message(1, {
            body: "",
            kind: "SYSTEM",
            systemEvent: "CALL",
            author: callerId === "ada" ? ada : bora,
            call: {
              id: "c1",
              outcome: "COMPLETED",
              callerId,
              answeredAt: "2026-05-01T10:00:00.000Z",
              endedAt: "2026-05-01T10:04:12.000Z",
            },
          }),
        ],
        nextCursor: null,
        hasMore: false,
      });

      const stream = await mountInApp(
        MessageStream,
        { roomId: "group-1", roomKind: "PRIVATE" },
        { MessageComposer: true, MessageBody: true, MessageAttachments: true },
      );

      expect(stream.get(".system-message-row .system-message-text").text()).toBe(text);
      expect(stream.get(".call-record-duration").text()).toBe("4:12");
    },
  );

  it("words a group call someone else made without a side", async () => {
    messages.list.mockResolvedValue({
      data: [
        message(1, {
          body: "",
          kind: "SYSTEM",
          systemEvent: "CALL",
          author: bora,
          call: {
            id: "c1",
            outcome: "MISSED",
            callerId: "bora",
            answeredAt: null,
            endedAt: "2026-05-01T10:00:30.000Z",
          },
        }),
      ],
      nextCursor: null,
      hasMore: false,
    });

    const stream = await mountInApp(
      MessageStream,
      { roomId: "group-1", roomKind: "GROUP" },
      { MessageComposer: true, MessageBody: true, MessageAttachments: true },
    );

    expect(stream.get(".system-message-row .system-message-text").text()).toBe(
      "Bora's call wasn't answered",
    );
  });
});

describe("open room after a refetch", () => {
  function problem(status: number, code: string): AxiosError {
    const response = {
      status,
      data: { type: "about:blank", title: code, status, code, detail: code, traceId: "trace-1" },
    } as AxiosResponse;
    return new AxiosError(code, undefined, undefined, undefined, response);
  }

  async function openRoom(): Promise<VueWrapper> {
    rooms.get.mockResolvedValueOnce(groupRoom({ name: "Sprint", customName: "Sprint" }));
    return mountInApp(
      RoomView,
      {},
      { MessageStream: true, PluginSlot: true, RoomRosterDrawer: true },
    );
  }

  async function refetch(error: AxiosError): Promise<void> {
    rooms.get.mockRejectedValue(error);
    await queryClient.invalidateQueries({ queryKey: ["rooms", "group-1"], exact: true });
    await settle();
  }

  it("shows room-not-found without the room once access is lost", async () => {
    const view = await openRoom();
    expect(view.find("message-stream-stub").exists()).toBe(true);

    await refetch(problem(404, "ROOM_NOT_FOUND"));

    expect(view.text()).toContain(t("errors.ROOM_NOT_FOUND"));
    expect(view.text()).not.toContain("Sprint");
    expect(view.find("message-stream-stub").exists()).toBe(false);
    expect(socket.unsubscribeRoom).toHaveBeenCalledWith("group-1");
  });

  it("keeps the room on screen when a refetch fails for another reason", async () => {
    const view = await openRoom();

    await refetch(problem(500, "INTERNAL_ERROR"));

    expect(view.text()).toContain("Sprint");
    expect(view.find("message-stream-stub").exists()).toBe(true);
    expect(socket.unsubscribeRoom).not.toHaveBeenCalled();
  });
});

describe("a group the caller has left", () => {
  const leftRoom = () =>
    groupRoom({ name: "Sprint", leftAt: stamp, participants: [], lastReadSequence: 4 });

  const roomStubs = { MessageStream: true, PluginSlot: true, RoomRosterDrawer: true };

  async function openRoom(first: Room): Promise<VueWrapper> {
    rooms.get.mockResolvedValueOnce(first);
    return mountInApp(RoomView, {}, roomStubs);
  }

  async function becomes(next: Room): Promise<void> {
    rooms.get.mockResolvedValue(next);
    await queryClient.invalidateQueries({ queryKey: ["rooms", "group-1"], exact: true });
    await settle();
  }

  const readOnly = (view: VueWrapper) =>
    view.get("message-stream-stub").attributes("readonly") === "true";

  it("opens read-only without room controls", async () => {
    const view = await openRoom(leftRoom());

    expect(readOnly(view)).toBe(true);
    expect(view.find(".room-header-people").exists()).toBe(false);
    expect(view.find(`button[aria-label="${t("rooms.mute")}"]`).exists()).toBe(false);
    expect(view.find("plugin-slot-stub").exists()).toBe(false);
    expect(view.text()).not.toContain(t("rooms.archived"));
  });

  it("shows the archived tag once the left group is archived", async () => {
    const view = await openRoom({ ...leftRoom(), hiddenAt: stamp });

    expect(view.get(".room-header").text()).toContain(t("rooms.archived"));
  });

  it("turns read-only and reloads messages when removed while viewing", async () => {
    const view = await openRoom(groupRoom({ name: "Sprint" }));
    expect(readOnly(view)).toBe(false);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await becomes(leftRoom());

    expect(readOnly(view)).toBe(true);
    expect(socket.unsubscribeRoom).toHaveBeenCalledWith("group-1");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["rooms", "group-1", "messages"] });
  });

  it("restores the composer and resubscribes when added back", async () => {
    const view = await openRoom(leftRoom());
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await becomes(groupRoom({ name: "Sprint" }));

    expect(readOnly(view)).toBe(false);
    expect(socket.subscribeRoom).toHaveBeenCalledWith("group-1");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["rooms", "group-1", "messages"] });
  });
});

describe("archiving left groups", () => {
  const cursor = {
    lastReadAt: null,
    unreadCount: 0,
    lastReadSequence: 0,
    mutedAt: null,
    participants: [],
  };

  function group(id: string, name: string, leftAt: string | null, hiddenAt: string | null = null) {
    return {
      id,
      kind: "GROUP" as const,
      name,
      customName: leftAt ? null : name,
      slug: "group",
      ...cursor,
      leftAt,
      hiddenAt,
    };
  }

  const directory: Directory = {
    projects: [],
    directRooms: [
      group("g-active", "Active", null),
      group("g-left", "Left", stamp),
      group("g-archived", "Old", stamp, stamp),
    ],
  };

  async function tree(showArchived: boolean): Promise<VueWrapper> {
    rooms.directory.mockResolvedValue(directory);
    return mountInApp(DirectoryTree, { showArchived }, { DirectPrivateSearch: true });
  }

  const rows = (view: VueWrapper) => view.findAll(".directory-private-entry");

  it("hides archived groups and does not ask for them while the control is off", async () => {
    const view = await tree(false);

    expect(rooms.directory).toHaveBeenCalledWith(false);
    expect(rows(view).map((row) => row.text())).toEqual(["Active", "Left"]);
  });

  it("asks for hidden groups and dims them while the control is on", async () => {
    const view = await tree(true);

    expect(rooms.directory).toHaveBeenCalledWith(true);
    expect(rows(view).map((row) => row.text())).toEqual(["Active", "Left", "Old"]);
    expect(rows(view)[2]?.classes()).toContain("directory-private-entry--archived");
    expect(rows(view)[1]?.classes()).not.toContain("directory-private-entry--archived");
  });

  it("offers archive or restore on left groups only", async () => {
    const view = await tree(true);

    const labels = rows(view).map((row) => {
      const control = row.find(".directory-group-archive");
      return control.exists() ? control.attributes("aria-label") : null;
    });

    expect(labels).toEqual([
      null,
      t("directory.archiveGroup", { name: "Left" }),
      t("directory.restoreGroup", { name: "Old" }),
    ]);
  });

  it("sends the new hidden state", async () => {
    rooms.markHidden.mockResolvedValue(groupRoom({ id: "g-left" }));
    const view = await tree(true);

    await rows(view)[1]?.get(".directory-group-archive").trigger("click");
    await settle();
    await rows(view)[2]?.get(".directory-group-archive").trigger("click");
    await settle();

    expect(rooms.markHidden.mock.calls).toEqual([
      ["g-left", { hidden: true }],
      ["g-archived", { hidden: false }],
    ]);
  });

  it("keeps a failed write in the page flow", async () => {
    rooms.markHidden.mockRejectedValue(new Error("down"));
    const view = await tree(false);

    await rows(view)[1]?.get(".directory-group-archive").trigger("click");
    await settle();

    expect(view.get(".directory-hide-error").text()).toBe(t("errors.unknown"));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("patches both cached directory variants", () => {
    const client = new QueryClient();
    client.setQueryData(["directory"], directory);
    client.setQueryData(["directory", "with-hidden"], directory);

    patchDirectories(client, (current) => applyRoomMute(current, "g-left", stamp));

    for (const key of [["directory"], ["directory", "with-hidden"]]) {
      const cached = client.getQueryData<Directory>(key);
      expect(cached?.directRooms.find((room) => room.id === "g-left")?.mutedAt).toBe(stamp);
    }
  });

  it("loads mention room labels with hidden groups", async () => {
    inbox.list.mockResolvedValue({ data: [], nextCursor: null, hasMore: false });

    await mountInApp(MentionsView, {});

    expect(rooms.directory).toHaveBeenCalledWith(true);
  });

  it("opens an archived group from search without unhiding it", async () => {
    const empty = { items: [], nextCursor: null };
    search.search.mockResolvedValue({
      people: empty,
      rooms: {
        items: [{ id: "g-archived", name: "Archived hit", kind: "GROUP", archivedAt: null }],
        nextCursor: null,
      },
      messages: empty,
      files: empty,
    });
    await mountInApp(ShellSpotlightSearch, {});
    useShellSearch().setOpen(true);
    await settle();
    await body().get(".shell-spotlight input").setValue("Archived");
    await new Promise((resolve) => setTimeout(resolve, 300));
    await settle();

    const row = body()
      .findAll(".shell-spotlight button")
      .find((node) => node.text().includes("Archived hit"));
    await row?.trigger("click");
    await settle();

    expect(router.currentRoute.value.params.roomId).toBe("g-archived");
    expect(rooms.markHidden).not.toHaveBeenCalled();
    useShellSearch().setOpen(false);
  });
});
