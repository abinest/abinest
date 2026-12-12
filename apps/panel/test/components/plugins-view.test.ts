import { type PluginListItem, type PluginList } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import { NMessageProvider, NSelect } from "naive-ui";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import { pluginsApi } from "@/api/plugins.api";
import { queryKeys } from "@/api/query-keys";
import { i18n } from "@/plugins/i18n";
import PluginsView from "@/views/plugins/PluginsView.vue";

vi.mock("@/api/plugins.api", () => ({ pluginsApi: { list: vi.fn() } }));

function item(pluginId: string, category: string | null): PluginListItem {
  return {
    pluginId,
    install: null,
    registry: { repository: "abinest/x", latestVersion: "0.1.0", releases: [] },
    listing: {
      name: null,
      description: null,
      category,
      iconUrl: null,
      screenshotUrls: [],
      changelogUrl: null,
    },
  };
}

function response(data: PluginListItem[]): PluginList {
  return { registry: { available: true }, data };
}

async function mountView(data: PluginListItem[]) {
  vi.mocked(pluginsApi.list).mockResolvedValue(response(data));
  const queryClient = new QueryClient();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/plugins/:pluginId", name: "plugin-detail", component: { render: () => null } },
    ],
  });
  const view = mount(NMessageProvider, {
    slots: { default: () => h(PluginsView) },
    global: { plugins: [i18n, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await flushPromises();
  return { view, queryClient };
}

type View = Awaited<ReturnType<typeof mountView>>["view"];

const names = (view: View) => view.findAll(".plugin-row-name").map((name) => name.text());

const offered = (view: View) =>
  view
    .findComponent(NSelect)
    .props("options")
    .map((option) => option.label);

async function select(view: View, value: string) {
  view.findComponent(NSelect).vm.$emit("update:value", value);
  await flushPromises();
}

describe("PluginsView category filter", () => {
  beforeEach(() => {
    vi.mocked(pluginsApi.list).mockReset();
  });

  it("offers only used categories and filters by them, including unknown ones", async () => {
    const { view } = await mountView([
      item("guard", "security"),
      item("poll-plugin", "communication"),
      item("hello-plugin", null),
    ]);
    expect(offered(view)).toEqual(["All categories", "Communication", "Other"]);

    await select(view, "other");
    expect(names(view)).toEqual(["guard"]);

    await select(view, "communication");
    expect(names(view)).toEqual(["poll-plugin"]);
  });

  it("shows no category filter when no plugin has a category", async () => {
    const { view } = await mountView([item("hello-plugin", null)]);
    expect(view.findComponent(NSelect).exists()).toBe(false);
  });

  it("returns to All categories when the selected one disappears", async () => {
    const { view, queryClient } = await mountView([
      item("poll-plugin", "communication"),
      item("clock", "time-tracking"),
    ]);
    await select(view, "communication");

    queryClient.setQueryData(queryKeys.plugins.list, response([item("clock", "time-tracking")]));
    await flushPromises();

    expect(view.findComponent(NSelect).props("value")).toBe("all");
    expect(names(view)).toEqual(["clock"]);
  });
});
