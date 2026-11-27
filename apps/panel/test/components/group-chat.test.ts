import { type Directory, type Message, type Room } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import DirectoryTree from "@/components/layout/DirectoryTree.vue";
import NewGroupDialog from "@/components/layout/NewGroupDialog.vue";
import MessageStream from "@/components/rooms/MessageStream.vue";
import RoomRosterDrawer from "@/components/rooms/RoomRosterDrawer.vue";
import SystemMessageRow from "@/components/rooms/SystemMessageRow.vue";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import RoomView from "@/views/rooms/RoomView.vue";

const socket = vi.hoisted(() => ({ unsubscribeRoom: vi.fn() }));
const rooms = vi.hoisted(() => ({
  get: vi.fn(),
  directory: vi.fn(),
  createGroup: vi.fn(),
  renameGroup: vi.fn(),
  addParticipant: vi.fn(),
  removeParticipant: vi.fn(),
  markRead: vi.fn(),
}));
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
    workspaceId: null,
    projectSlug: null,
    archivedAt: null,
    hiddenAt: null,
    lastReadAt: null,
    unreadCount: 0,
    lastReadSequence: 0,
    lastMessageSequence: 0,
    mutedAt: null,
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
});

describe("NewGroupDialog", () => {
  async function openDialog(): Promise<void> {
    await mountInApp(NewGroupDialog, { show: true });
    await body().get(".people-picker input").setValue("de");
    await settle();
  }

  const submit = () => body().get(".new-group-submit").element as HTMLButtonElement;

  it("enables create only with two people and previews the derived name", async () => {
    await openDialog();

    await pick("Cem");
    expect(submit().disabled).toBe(true);

    await pick("Bora");
    expect(submit().disabled).toBe(false);
    expect(body().get(".new-group-modal input").attributes("placeholder")).toBe("Bora, Cem");
  });

  it("creates an unnamed group without sending a name and opens it", async () => {
    rooms.createGroup.mockResolvedValue(groupRoom({ id: "group-9" }));
    await openDialog();
    await pick("Bora");
    await pick("Cem");

    await click(".new-group-submit");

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
    await openDialog();
    await pick("Bora");
    await pick("Cem");

    await click(".new-group-submit");

    expect(body().find(".new-group-modal").exists()).toBe(true);
    expect(body().get(".new-group-modal").text()).toContain(t("errors.USER_NOT_FOUND"));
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

  it("leaves after confirmation and navigates away", async () => {
    rooms.removeParticipant.mockResolvedValue(undefined);
    await mountInApp(RoomRosterDrawer, { room: groupRoom(), show: true });

    await click(".room-roster-leave");
    expect(rooms.removeParticipant).not.toHaveBeenCalled();
    await confirm();

    expect(rooms.removeParticipant).toHaveBeenCalledWith("group-1", "ada");
    expect(router.currentRoute.value.name).toBe("dashboard");
  });

  it("warns the last participant that leaving deletes the group", async () => {
    await mountInApp(RoomRosterDrawer, {
      room: groupRoom({ participants: [{ userId: "ada", ...author("ada", "Ada") }] }),
      show: true,
    });

    await click(".room-roster-leave");

    expect(body().text()).toContain(t("rooms.leaveGroupLastConfirm"));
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
