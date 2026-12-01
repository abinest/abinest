import { ErrorCode, type ProjectCreationMode, type UserRole } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import SetupGuide from "@/components/dashboard/SetupGuide.vue";
import { type SetupStep } from "@/lib/panel-landing";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import ProjectCreateView from "@/views/projects/ProjectCreateView.vue";
import ProjectsListView from "@/views/projects/ProjectsListView.vue";

const api = vi.hoisted(() => ({ read: vi.fn(), list: vi.fn(), create: vi.fn() }));

vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: { read: api.read } }));
vi.mock("@/api/projects.api", () => ({
  projectsApi: { list: api.list, create: api.create },
}));
vi.mock("@/api/workspaces.api", () => ({ workspacesApi: {} }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => ({ success: vi.fn(), error: vi.fn() }),
}));

let wrapper: VueWrapper | undefined;
let router: Router;

function givenMode(projectCreation: ProjectCreationMode): void {
  api.read.mockResolvedValue({
    appName: "abinest",
    callsEnabled: false,
    uploadLimits: { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null },
    access: { registration: "open", projectCreation, maxJoinLinkDuration: "unlimited" },
  });
}

async function render(
  component: Component,
  role: UserRole,
  options: { path?: string; props?: Record<string, unknown> } = {},
): Promise<VueWrapper> {
  const blank = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: blank },
      { path: "/projects", name: "projects", component: blank },
      { path: "/projects/new", name: "project-create", component: blank },
      { path: "/projects/:slug", name: "project-detail", component: blank },
    ],
  });
  await router.push(options.path ?? "/");
  const pinia = createPinia();
  setActivePinia(pinia);
  // Test double: only the platform role matters here.
  useAuthStore().setUser({ id: "u1", role } as never);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(component, {
    props: options.props,
    global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await flushPromises();
  return wrapper;
}

const createButtons = () =>
  wrapper!.findAll("button").filter((item) => item.text() === "Create project");

const cases: [ProjectCreationMode, UserRole, boolean][] = [
  ["everyone", "USER", true],
  ["everyone", "ADMIN", true],
  ["admins", "USER", false],
  ["admins", "ADMIN", true],
];

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  i18n.global.locale.value = "en";
  givenMode("everyone");
  api.list.mockResolvedValue({ data: [], nextCursor: null, hasMore: false });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe.each(cases)("in %s mode for a %s", (mode, role, allowed) => {
  beforeEach(() => givenMode(mode));

  it(`${allowed ? "offers" : "hides"} creation in the project list`, async () => {
    await render(ProjectsListView, role);

    expect(createButtons()).toHaveLength(allowed ? 1 : 0);
  });

  it(`${allowed ? "shows" : "leaves"} the create screen`, async () => {
    await render(ProjectCreateView, role, { path: "/projects/new" });

    expect(wrapper!.find("form").exists()).toBe(allowed);
    expect(router.currentRoute.value.name).toBe(allowed ? "project-create" : "projects");
  });

  it(`${allowed ? "shows the project form" : "asks for an invitation"} in the guide`, async () => {
    await render(SetupGuide, role, { props: { step: { kind: "project" } } });

    expect(wrapper!.find("form").exists()).toBe(allowed);
    expect(wrapper!.text().includes("You need an invitation to a project.")).toBe(!allowed);
    expect(wrapper!.text().includes("Name the project.")).toBe(allowed);
  });
});

describe("setup guide steps after the project", () => {
  beforeEach(() => givenMode("admins"));

  it.each<SetupStep>([
    { kind: "workspace", projectSlug: "acme" },
    { kind: "room", projectSlug: "acme", workspaceSlug: "general" },
  ])("keeps the $kind form for a USER", async (step) => {
    await render(SetupGuide, "USER", { props: { step } });

    expect(wrapper!.find("form").exists()).toBe(true);
    expect(wrapper!.text()).not.toContain("You need an invitation");
  });

  it("keeps the member explanation", async () => {
    await render(SetupGuide, "USER", { props: { step: { kind: "member" } } });

    expect(wrapper!.find("form").exists()).toBe(false);
    expect(wrapper!.text()).toContain("A project admin has to add a workspace or a room.");
  });
});

describe("a rejected create", () => {
  function reject(): void {
    const code = ErrorCode.PROJECT_CREATION_RESTRICTED;
    const error = new AxiosError("rejected");
    // Test double: the panel reads only the status and the problem body.
    error.response = {
      status: 403,
      data: { type: "about:blank", title: "No", status: 403, detail: "raw", code, traceId: "t" },
    } as AxiosResponse;
    api.create.mockRejectedValue(error);
  }

  it.each([
    ["create screen", ProjectCreateView, {}],
    ["setup guide", SetupGuide, { step: { kind: "project" } }],
  ])("shows the translated message on the %s", async (_label, component, props) => {
    reject();
    await render(component, "USER", { path: "/projects/new", props });

    await wrapper!.find("input").setValue("New");
    await wrapper!.get("form").trigger("submit");
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();

    expect(wrapper!.text()).toContain("Only admins can create projects.");
  });
});
