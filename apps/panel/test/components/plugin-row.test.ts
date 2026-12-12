import { type PluginListItem, type PluginListing } from "@abinest/contracts";
import { mount } from "@vue/test-utils";
import { NList } from "naive-ui";
import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PluginRow from "@/components/plugins/PluginRow.vue";
import { i18n } from "@/plugins/i18n";

function mountRow(pluginId: string, listing: Partial<PluginListing> = {}) {
  const item: PluginListItem = {
    pluginId,
    install: null,
    registry: { repository: "abinest/x", latestVersion: "0.1.0", releases: [] },
    listing: {
      name: null,
      description: null,
      category: null,
      iconUrl: null,
      screenshotUrls: [],
      changelogUrl: null,
      ...listing,
    },
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/plugins/:pluginId", name: "plugin-detail", component: { render: () => null } },
    ],
  });
  return mount(NList, {
    slots: {
      default: () => h(PluginRow, { item, registryAvailable: true, busyAction: null, error: null }),
    },
    global: { plugins: [i18n, router] },
  });
}

describe("PluginRow listing", () => {
  afterEach(() => {
    i18n.global.locale.value = "en";
  });

  it("shows the name, id, description, category and the name's letter", () => {
    const row = mountRow("poll-plugin", {
      name: "Polls",
      description: "Vote in rooms",
      category: "communication",
    });
    expect(row.find(".plugin-icon").text()).toBe("P");
    expect(row.find(".plugin-row-name").text()).toBe("Polls");
    expect(row.find(".plugin-row-id").text()).toBe("poll-plugin");
    expect(row.find(".plugin-row-description").text()).toBe("Vote in rooms");
    expect(row.text()).toContain("Communication");
  });

  it("falls back to the id without listing information", () => {
    const row = mountRow("hello-plugin");
    expect(row.find(".plugin-icon").text()).toBe("H");
    expect(row.find(".plugin-row-name").text()).toBe("hello-plugin");
    expect(row.find(".plugin-row-id").exists()).toBe(false);
    expect(row.find(".plugin-row-description").exists()).toBe(false);
    expect(row.findAll(".n-tag").map((tag) => tag.text())).toEqual(["Available"]);
    expect(row.text()).toContain("Install");
  });

  it("labels an unknown category as Other, in the active locale", () => {
    i18n.global.locale.value = "tr";
    expect(mountRow("guard", { category: "security" }).text()).toContain("Diğer");
    expect(mountRow("poll-plugin", { category: "project-management" }).text()).toContain(
      "Proje yönetimi",
    );
  });

  it("links the name to the plugin's detail page", () => {
    const row = mountRow("poll-plugin", { name: "Polls" });
    expect(row.find("a.plugin-row-name").attributes("href")).toBe("/plugins/poll-plugin");
  });

  it("shows the icon image when the listing has one", () => {
    const row = mountRow("poll-plugin", {
      name: "Polls",
      iconUrl: "/api/v1/plugins/poll-plugin/listing/icon?v=1.0.0",
    });
    expect(row.find(".plugin-icon img").attributes("src")).toBe(
      "/api/v1/plugins/poll-plugin/listing/icon?v=1.0.0",
    );
  });

  it("falls back to the letter when the icon does not load", async () => {
    const row = mountRow("poll-plugin", {
      name: "Polls",
      iconUrl: "/api/v1/plugins/poll-plugin/listing/icon?v=1.0.0",
    });
    await row.find(".plugin-icon img").trigger("error");
    expect(row.find(".plugin-icon img").exists()).toBe(false);
    expect(row.find(".plugin-icon").text()).toBe("P");
  });
});
