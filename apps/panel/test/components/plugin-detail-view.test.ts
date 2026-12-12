import { type PluginListItem } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import { NMessageProvider } from "naive-ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { RouterView, createMemoryHistory, createRouter } from "vue-router";

import { pluginsApi } from "@/api/plugins.api";
import { needsPluginReload } from "@/composables/usePluginActions";
import { i18n } from "@/plugins/i18n";
import PluginDetailView from "@/views/plugins/PluginDetailView.vue";
import PluginsView from "@/views/plugins/PluginsView.vue";

vi.mock("@/api/plugins.api", () => ({
  pluginsApi: { list: vi.fn(), changelog: vi.fn(), install: vi.fn() },
}));

const registry = {
  repository: "abinest/poll-plugin",
  latestVersion: "1.1.0",
  releases: [
    { version: "1.1.0", prerelease: false, publishedAt: "2026-11-02T10:00:00Z", compatible: true },
    {
      version: "1.2.0-rc.1",
      prerelease: true,
      publishedAt: "2026-12-01T10:00:00Z",
      compatible: false,
    },
    { version: "1.0.0", prerelease: false, publishedAt: "2026-10-01T10:00:00Z", compatible: true },
  ],
};

function item(overrides: Partial<PluginListItem> = {}): PluginListItem {
  return {
    pluginId: "poll-plugin",
    install: null,
    registry,
    listing: {
      name: "Polls",
      description: "Vote in rooms",
      category: "communication",
      iconUrl: null,
      screenshotUrls: [],
      changelogUrl: null,
    },
    ...overrides,
  };
}

async function mountAt(path: string, data: PluginListItem[]) {
  vi.mocked(pluginsApi.list).mockResolvedValue({ registry: { available: true }, data });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/plugins", name: "plugins", component: PluginsView },
      { path: "/plugins/:pluginId", name: "plugin-detail", component: PluginDetailView },
    ],
  });
  await router.push(path);
  const view = mount(NMessageProvider, {
    slots: { default: () => h(RouterView) },
    global: {
      plugins: [
        i18n,
        router,
        [
          VueQueryPlugin,
          { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        ],
      ] as never,
    },
  });
  await flushPromises();
  return { view, router };
}

describe("PluginDetailView", () => {
  beforeEach(() => {
    vi.mocked(pluginsApi.list).mockReset();
    vi.mocked(pluginsApi.changelog).mockReset();
    vi.mocked(pluginsApi.install).mockReset();
    needsPluginReload.value = false;
  });

  afterEach(() => {
    i18n.global.locale.value = "en";
  });

  it("says so when the plugin is not in the list", async () => {
    const { view } = await mountAt("/plugins/missing", [item()]);
    expect(view.text()).toContain("This plugin is not in the list.");
    expect(view.find("a[href='/plugins']").exists()).toBe(true);
  });

  it("shows a plugin without any listing files as just its header and versions", async () => {
    const { view } = await mountAt("/plugins/poll-plugin", [item()]);
    expect(view.text()).toContain("Polls");
    expect(view.text()).toContain("Vote in rooms");
    expect(view.text()).toContain("Communication");
    expect(view.text()).not.toContain("Screenshots");
    expect(view.text()).not.toContain("Changelog");
    expect(view.findAll(".plugin-detail-version")).toHaveLength(3);
    expect(view.text()).toContain("Pre-release");
    expect(view.text()).toContain("Incompatible");
    expect(view.text()).toContain("Published");
  });

  it("links the repository only when it is a plain owner/repo slug", async () => {
    const { view } = await mountAt("/plugins/poll-plugin", [item()]);
    expect(view.find("a[href='https://github.com/abinest/poll-plugin']").attributes("rel")).toBe(
      "noopener noreferrer",
    );

    const odd = item({ registry: { ...registry, repository: "https://evil.example/x" } });
    const { view: other } = await mountAt("/plugins/poll-plugin", [odd]);
    expect(other.find("a[href^='https://evil']").exists()).toBe(false);
    expect(other.text()).toContain("https://evil.example/x");
  });

  it("shows a local plugin without versions or a repository", async () => {
    const local = item({
      registry: null,
      install: {
        version: "0.1.0",
        source: "LOCAL",
        enabled: true,
        running: true,
        present: true,
      } as PluginListItem["install"],
      listing: { ...item().listing, name: null, description: null, category: null },
    });
    const { view } = await mountAt("/plugins/poll-plugin", [local]);
    expect(view.text()).toContain("Local");
    expect(view.find(".plugin-detail-version").exists()).toBe(false);
    expect(view.text()).not.toContain("Repository");
  });

  it("shows the changelog as text and a failure message when it cannot be loaded", async () => {
    vi.mocked(pluginsApi.changelog).mockResolvedValue("sentinel\n\n## 1.0.0\n\n- first");
    const withChangelog = item({
      listing: {
        ...item().listing,
        changelogUrl: "/api/v1/plugins/poll-plugin/listing/changelog?v=1.1.0",
      },
    });
    const { view } = await mountAt("/plugins/poll-plugin", [withChangelog]);
    expect(view.find(".plugin-changelog").text()).toContain("first");

    vi.mocked(pluginsApi.changelog).mockRejectedValue(new Error("boom"));
    const { view: failed } = await mountAt("/plugins/poll-plugin", [
      item({
        listing: {
          ...item().listing,
          changelogUrl: "/api/v1/plugins/poll-plugin/listing/changelog?v=2",
        },
      }),
    ]);
    expect(failed.text()).toContain("The changelog could not be loaded.");
    expect(failed.find(".plugin-changelog").exists()).toBe(false);
  });

  it("lists screenshots with an alt text and leaves the section out when there are none", async () => {
    const withShots = item({
      listing: {
        ...item().listing,
        screenshotUrls: ["/api/v1/plugins/poll-plugin/listing/screenshots/0?v=1.1.0"],
      },
    });
    const { view } = await mountAt("/plugins/poll-plugin", [withShots]);
    const image = view.find(".plugin-detail-screenshot img");
    expect(image.attributes("alt")).toBe("Polls, screenshot 1");
    expect(view.text()).toContain("Screenshots");
  });

  it("keeps the reload hint after installing and moving to the list", async () => {
    vi.mocked(pluginsApi.install).mockResolvedValue(
      item({
        install: {
          version: "1.1.0",
          source: "REGISTRY",
          enabled: true,
          running: true,
          present: true,
        } as PluginListItem["install"],
      }),
    );
    const { view, router } = await mountAt("/plugins/poll-plugin", [item()]);
    const install = view.findAll("button").find((button) => button.text() === "Install");
    await install?.trigger("click");
    await flushPromises();
    expect(view.text()).toContain("Reload the page");

    await router.push("/plugins");
    await flushPromises();
    expect(view.text()).toContain("Reload the page");
  });
});
