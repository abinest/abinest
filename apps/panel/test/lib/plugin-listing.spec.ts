import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type PluginListItem, type PluginListing } from "@abinest/contracts";

import { filterPluginItems } from "../../src/lib/plugin-filter.ts";
import {
  avatarLetter,
  categoryOf,
  entryTitle,
  offeredCategories,
} from "../../src/lib/plugin-listing.ts";

function item(pluginId: string, listing: Partial<PluginListing> = {}): PluginListItem {
  return {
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
}

const polls = item("poll-plugin", {
  name: "Polls",
  description: "Vote in rooms",
  category: "communication",
});
const bare = item("hello-plugin");
const unknown = item("guard", { category: "security" });
const other = item("misc", { category: "other" });

describe("entryTitle", () => {
  it("is the listing name, or the id without one", () => {
    assert.equal(entryTitle(polls), "Polls");
    assert.equal(entryTitle(bare), "hello-plugin");
  });
});

describe("avatarLetter", () => {
  it("upper-cases the first character, keeping an emoji whole", () => {
    assert.equal(avatarLetter("hello-plugin"), "H");
    assert.equal(avatarLetter("🎯 Goals"), "🎯");
  });
});

describe("categoryOf", () => {
  it("keeps a known category and null, and maps an unknown one to other", () => {
    assert.equal(categoryOf(polls), "communication");
    assert.equal(categoryOf(bare), null);
    assert.equal(categoryOf(unknown), "other");
  });
});

describe("offeredCategories", () => {
  it("lists only used categories, once, in the fixed order", () => {
    assert.deepEqual(offeredCategories([unknown, bare, polls, other]), ["communication", "other"]);
    assert.deepEqual(offeredCategories([bare]), []);
  });
});

describe("filterPluginItems with listing information", () => {
  const items = [polls, bare, unknown, other];
  const ids = (search: string, category?: Parameters<typeof filterPluginItems>[3]) =>
    filterPluginItems(items, "all", search, category).map((entry) => entry.pluginId);

  it("searches the name and the description, ignoring case", () => {
    assert.deepEqual(ids("POLLS"), ["poll-plugin"]);
    assert.deepEqual(ids("vote"), ["poll-plugin"]);
  });

  it("keeps only the selected category", () => {
    assert.deepEqual(ids("", "communication"), ["poll-plugin"]);
    assert.deepEqual(ids("", "other"), ["guard", "misc"]);
    assert.deepEqual(ids("hello", "communication"), []);
  });
});
