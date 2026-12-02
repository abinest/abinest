import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { compileStyle, parse } from "vue/compiler-sfc";

const SOURCE = new URL("../../src/components/presence/PresenceDot.vue", import.meta.url);

function compiledSelectors(): string[] {
  const [style] = parse(readFileSync(SOURCE, "utf8")).descriptor.styles;
  assert.ok(style?.scoped);
  const { code, errors } = compileStyle({
    source: style.content,
    filename: "PresenceDot.vue",
    id: "data-v-test",
    scoped: true,
  });
  assert.deepEqual(errors, []);
  return [...code.matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap(([, selectors = ""]) =>
    selectors.split(",").map((selector) => selector.trim()),
  );
}

// `:global()` replaces the whole selector, so anything written after it is silently dropped.
describe("PresenceDot compiled styles", () => {
  it("keeps every rule on the dot", () => {
    for (const selector of compiledSelectors()) {
      assert.match(selector, /\.presence-dot\b/);
    }
  });

  it("colors each tone from a theme variable", () => {
    const [style] = parse(readFileSync(SOURCE, "utf8")).descriptor.styles;
    for (const tone of ["available", "away", "busy", "offline"]) {
      const rule = new RegExp(`\\.presence-dot--${tone}\\s*\\{[^}]*background:([^;]+);`);
      const background = style?.content.match(rule)?.[1] ?? "";
      assert.match(background, /var\(--/, `no theme variable for ${tone}`);
      assert.doesNotMatch(background, /#|rgb/, `fixed color for ${tone}`);
    }
  });
});
