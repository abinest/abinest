import { type Directory, type DirectoryProject } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import DirectoryTree from "@/components/layout/DirectoryTree.vue";
import ProjectInviteDialog from "@/components/projects/ProjectInviteDialog.vue";
import { i18n } from "@/plugins/i18n";

const rooms = vi.hoisted(() => ({ directory: vi.fn() }));

vi.mock("@/api/rooms.api", () => ({ roomsApi: rooms }));
vi.mock("@/router", () => ({ isRoomRouteName: () => false }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => ({ success: vi.fn() }),
}));

const t = (key: string) => i18n.global.t(key);

function project(id: string, membershipRole: DirectoryProject["membershipRole"]): DirectoryProject {
  return {
    id,
    name: `Project ${id}`,
    slug: `project-${id}`,
    membershipRole,
    workspaces: [
      { id: `w-${id}`, name: `Workspace ${id}`, slug: "general", position: 0, rooms: [] },
    ],
  };
}

let wrapper: VueWrapper | undefined;
let router: Router;

async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

const body = () => new DOMWrapper(document.body);

async function mountTree(projects: DirectoryProject[]): Promise<VueWrapper> {
  const directory: Directory = { projects, privateRooms: [], groupRooms: [] };
  rooms.directory.mockResolvedValue(directory);
  const empty = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "home", component: empty },
      { path: "/projects/:slug/members", name: "project-members", component: empty },
      { path: "/join/:token", name: "project-join", component: empty },
    ],
  });
  await router.push("/");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const mounted = mount(DirectoryTree, {
    props: { showArchived: false },
    global: {
      plugins: [i18n, createPinia(), router, [VueQueryPlugin, { queryClient }]],
      stubs: {
        DirectPrivateSearch: true,
        DirectoryCreateDialog: true,
        DirectoryRenameDialog: true,
        ProjectInviteDialog: true,
      },
    },
    attachTo: document.body,
  });
  wrapper = mounted;
  await settle();
  return mounted;
}

function projectRow(tree: VueWrapper, index: number): DOMWrapper<Element> {
  const row = tree.findAll(".directory-project")[index];
  if (!row) {
    throw new Error(`missing project row ${index}`);
  }
  return row;
}

async function openMenu(tree: VueWrapper, index: number): Promise<string[]> {
  await projectRow(tree, index).find(".directory-project-menu").trigger("click");
  await settle();
  return body()
    .findAll(".n-dropdown-option")
    .map((option) => option.text());
}

async function choose(label: string): Promise<void> {
  const option = body()
    .findAll(".n-dropdown-option-body")
    .find((candidate) => candidate.text() === label);
  if (!option) {
    throw new Error(`missing menu option ${label}`);
  }
  await option.trigger("click");
  await settle();
}

beforeEach(() => {
  rooms.directory.mockReset();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("DirectoryTree project actions", () => {
  it("shows no actions on a member row", async () => {
    const tree = await mountTree([project("a", "MEMBER")]);

    const row = projectRow(tree, 0);
    expect(row.find(".directory-project-menu").exists()).toBe(false);
    expect(row.find(".directory-project-done").exists()).toBe(false);
    expect(row.find(`[aria-label="${t("directory.addWorkspace")}"]`).exists()).toBe(false);
  });

  it("lists the four admin actions in order without toggling or navigating", async () => {
    const tree = await mountTree([project("a", "ADMIN")]);
    const branch = projectRow(tree, 0).find(".directory-branch-button");
    expect(branch.attributes("aria-expanded")).toBe("true");

    const labels = await openMenu(tree, 0);

    expect(labels).toEqual([
      t("directory.invite"),
      t("directory.addWorkspace"),
      t("directory.edit"),
      t("directory.manageMembers"),
    ]);
    expect(branch.attributes("aria-expanded")).toBe("true");
    expect(router.currentRoute.value.name).toBe("home");
  });

  it("turns edit mode on from the menu and off from the Done control", async () => {
    const tree = await mountTree([project("a", "ADMIN")]);

    await openMenu(tree, 0);
    await choose(t("directory.edit"));

    expect(projectRow(tree, 0).classes()).toContain("directory-project--editing");
    const done = projectRow(tree, 0).find(".directory-project-done");
    expect(done.exists()).toBe(true);
    expect(router.currentRoute.value.name).toBe("home");

    await done.trigger("click");
    await settle();

    expect(projectRow(tree, 0).classes()).not.toContain("directory-project--editing");
    expect(projectRow(tree, 0).find(".directory-project-done").exists()).toBe(false);
  });

  it("labels the edit item Done editing while edit mode is on", async () => {
    const tree = await mountTree([project("a", "ADMIN")]);
    await openMenu(tree, 0);
    await choose(t("directory.edit"));

    const labels = await openMenu(tree, 0);

    expect(labels[2]).toBe(t("directory.doneEditing"));
  });

  it("keeps only the latest project in edit mode", async () => {
    const tree = await mountTree([project("a", "ADMIN"), project("b", "ADMIN")]);

    await openMenu(tree, 0);
    await choose(t("directory.edit"));
    await openMenu(tree, 1);
    await choose(t("directory.edit"));

    expect(projectRow(tree, 0).classes()).not.toContain("directory-project--editing");
    expect(projectRow(tree, 1).classes()).toContain("directory-project--editing");
  });

  it("opens the members screen from Manage members", async () => {
    const tree = await mountTree([project("a", "ADMIN")]);

    await openMenu(tree, 0);
    await choose(t("directory.manageMembers"));

    expect(router.currentRoute.value.name).toBe("project-members");
    expect(router.currentRoute.value.params.slug).toBe("project-a");
    expect(tree.emitted("navigate")).toHaveLength(1);
  });

  it("opens the invite dialog for that project", async () => {
    const tree = await mountTree([project("a", "ADMIN")]);

    await openMenu(tree, 0);
    await choose(t("directory.invite"));

    const dialog = tree.findComponent(ProjectInviteDialog);
    expect(dialog.props("show")).toBe(true);
    expect(dialog.props("projectSlug")).toBe("project-a");
    expect(router.currentRoute.value.name).toBe("home");
  });
});
