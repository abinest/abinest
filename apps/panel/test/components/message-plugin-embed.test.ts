import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { type JSONContent } from "@tiptap/vue-3";
import { describe, expect, it } from "vitest";

import {
  createMessagePluginEmbed,
  embedChipLabel,
  isEmbedTokenId,
} from "@/components/rooms/messagePluginEmbed";

const kinds: Record<string, string> = { cm3x: "poll" };
const manager = new MarkdownManager({
  extensions: [
    StarterKit.configure({ link: false }),
    createMessagePluginEmbed({ resolveKind: (id) => kinds[id] }),
  ],
});

const paragraph = (...content: JSONContent[]): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content }],
});
const text = (value: string): JSONContent => ({ type: "text", text: value });
const chip = (id: string): JSONContent => ({ type: "pluginEmbed", attrs: { id, kind: null } });

describe("plugin embed chip", () => {
  it("serializes to a plugin token", () => {
    expect(manager.serialize(paragraph(text("Where? "), chip("cm3x")))).toBe(
      "Where? <plugin:cm3x>",
    );
  });

  it("parses stored tokens back into chips with the message's kind, or the fallback", () => {
    const doc = manager.parse("Where? <plugin:cm3x> <plugin:gone>");
    const chips: JSONContent[] = (doc.content?.[0]?.content ?? []).filter(
      (node: JSONContent) => node.type === "pluginEmbed",
    );
    expect(chips.map((node) => node.attrs?.id as string)).toEqual(["cm3x", "gone"]);
    expect(chips.map((node) => embedChipLabel(node.attrs?.kind as string | undefined))).toEqual([
      "[poll]",
      "[plugin]",
    ]);
  });

  it("round-trips a body unchanged", () => {
    const body = "Where should we eat? <plugin:cm3x>";
    expect(manager.serialize(manager.parse(body))).toBe(body);
  });

  it("does not serialize typed `<plugin:…>` text as a token", () => {
    const markdown = manager.serialize(paragraph(text("<plugin:cm3x>")));
    expect(markdown).not.toContain("<plugin:");
  });

  it("accepts only ids that fit the token grammar", () => {
    expect(isEmbedTokenId("cm3x_-9")).toBe(true);
    for (const bad of ["", "bad id", "a>b", "x".repeat(129), 5, null]) {
      expect(isEmbedTokenId(bad)).toBe(false);
    }
  });
});
