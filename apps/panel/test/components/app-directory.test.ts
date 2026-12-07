import { type Directory, type PublicUser, type WorkspaceRoom } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import AppDirectory from "@/components/layout/AppDirectory.vue";
import DirectoryFooter from "@/components/layout/DirectoryFooter.vue";
import DirectoryView from "@/components/layout/DirectoryView.vue";
import { useSidebarView } from "@/composables/useSidebarView";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";

const rooms = vi.hoisted(() => ({ directory: vi.fn() }));
const inbox = vi.hoisted(() => ({ list: vi.fn(), markRead: vi.fn() }));

vi.mock("@/api/rooms.api", () => ({ roomsApi: rooms }));
vi.mock("@/api/notifications.api", () => ({ notificationsApi: inbox }));
vi.mock("@/api/public-settings.api", () => ({
  publicSettingsApi: { read: () => Promise.resolve({ appName: "Acme", callsEnabled: false }) },
}));
vi.mock("@/router", () => ({ isRoomRouteName: () => false }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => ({ success: vi.fn(), error: vi.fn() }),
}));

const stamp = "2026-05-01T10:00:00.000Z";

function room(id: string, name: string, archivedAt: string | null = null): WorkspaceRoom {
  return {
    id,
    name,
    slug: id,
    kind: "CHAT",
    plugin: null,
    position: archivedAt ? null : 0,
    archivedAt,
    unreadCount: 0,
    lastReadSequence: 0,
    mutedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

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
          rooms: [room("r1", "sketches"), room("r2", "retired", stamp)],
        },
        {
          id: "w2",
          name: "Build",
          slug: "build",
          position: 1,
          rooms: [room("r3", "pipeline")],
        },
      ],
    },
  ],
  directRooms: [],
};

let wrapper: VueWrapper | undefined;

async function render(component: Component): Promise<VueWrapper> {
  const pinia = createPinia();
  setActivePinia(pinia);
  // Test double: the footer reads only these fields.
  useAuthStore().user = { id: "u1", email: "ada@example.com", name: "Ada" } as PublicUser;
  const empty = { render: () => null };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...["/", "/profile", "/projects", "/time", "/users", "/plugins", "/settings"].map((path) => ({
        path,
        component: empty,
      })),
      { path: "/rooms/:roomId/messages/:messageId", name: "room-message", component: empty },
    ],
  });
  await router.push("/");
  wrapper = mount(component, {
    global: {
      plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient: new QueryClient() }]] as never,
    },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

const archive = () => wrapper!.get(".directory-view-archive");
const tab = (view: string) => wrapper!.get(`[role="tab"][data-view="${view}"]`);
const panel = () => wrapper!.get('[role="tabpanel"]:not([style*="display: none"])');

const branch = (label: string) =>
  wrapper!.findAll(".directory-branch-button").find((button) => button.text().includes(label))!;

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  useSidebarView().select("directory");
  i18n.global.locale.value = "en";
  rooms.directory.mockResolvedValue(directory);
  inbox.list.mockResolvedValue({ data: [], nextCursor: null, hasMore: false });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("DirectoryView", () => {
  it.each([
    ["en", "Directory"],
    ["tr", "Dizin"],
  ] as const)("titles its header in %s", async (locale, title) => {
    i18n.global.locale.value = locale;

    await render(DirectoryView);

    expect(wrapper!.get(".sidebar-view-header h2").text()).toBe(title);
    expect(wrapper!.find(".sidebar-view-header .directory-view-archive").exists()).toBe(true);
  });

  it("reveals and hides archived rooms from the header control", async () => {
    await render(DirectoryView);
    expect(wrapper!.text()).not.toContain("retired");
    expect(archive().attributes("aria-pressed")).toBe("false");

    await archive().trigger("click");
    await flushPromises();

    expect(wrapper!.text()).toContain("retired");
    expect(archive().attributes("aria-pressed")).toBe("true");

    await archive().trigger("click");
    await flushPromises();

    expect(wrapper!.text()).not.toContain("retired");
  });
});

describe("AppDirectory", () => {
  it("keeps only the name and search in the masthead", async () => {
    await render(AppDirectory);

    const masthead = wrapper!.get(".app-directory-masthead");
    expect(masthead.get(".app-name").text()).toBe("Acme");
    expect(masthead.findAll("button")).toHaveLength(1);
    expect(masthead.get("button").classes()).toContain("directory-search");
  });

  it("labels the visible panel with its tab", async () => {
    await render(AppDirectory);

    for (const view of ["directory", "mentions", "notifications"]) {
      await tab(view).trigger("click");

      expect(panel().attributes("aria-labelledby")).toBe(tab(view).attributes("id"));
      expect(panel().attributes("id")).toBe(tab(view).attributes("aria-controls"));
    }
  });

  it("shows a Mentions header without the archive control", async () => {
    await render(AppDirectory);

    await tab("mentions").trigger("click");

    expect(panel().get("h2").text()).toBe("Mentions");
    expect(panel().find(".directory-view-archive").exists()).toBe(false);
  });

  it("keeps the tree state across a view switch without reloading it", async () => {
    await render(AppDirectory);
    await branch("Build").trigger("click");
    await archive().trigger("click");
    await flushPromises();
    const requests = rooms.directory.mock.calls.length;

    await tab("mentions").trigger("click");
    await flushPromises();
    await tab("directory").trigger("click");
    await flushPromises();

    expect(branch("Design").attributes("aria-expanded")).toBe("true");
    expect(branch("Build").attributes("aria-expanded")).toBe("false");
    expect(archive().attributes("aria-pressed")).toBe("true");
    expect(wrapper!.text()).toContain("retired");
    expect(rooms.directory.mock.calls).toHaveLength(requests);
  });

  it("reports navigation from a mention row, which closes the drawer", async () => {
    inbox.list.mockResolvedValue({
      data: [
        {
          id: "n1",
          userId: "u1",
          type: "message.mentioned",
          title: "Mention",
          body: "",
          data: { roomId: "r1", messageId: "m1" },
          readAt: stamp,
          createdAt: stamp,
        },
      ],
      nextCursor: null,
      hasMore: false,
    });
    await render(AppDirectory);
    await tab("mentions").trigger("click");
    await flushPromises();
    expect(wrapper!.emitted("navigate")).toBeUndefined();

    await wrapper!.get("button.mention-row-main").trigger("click");

    expect(wrapper!.emitted("navigate")).toHaveLength(1);
  });
});

describe("DirectoryFooter", () => {
  it("shows the account trigger and no notification control", async () => {
    await render(DirectoryFooter);

    const buttons = wrapper!.findAll("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.classes()).toContain("user-menu-trigger");
    expect(inbox.list).not.toHaveBeenCalled();
  });
});
