import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createRenderer, h, nextTick, type Component, type FunctionalComponent } from "vue";

import PluginBoundary from "../../src/plugins/panel-plugins/PluginBoundary.ts";

interface FakeNode {
  type: string;
  text: string;
  children: FakeNode[];
  parent: FakeNode | null;
}

const node = (type: string, text = ""): FakeNode => ({ type, text, children: [], parent: null });

// A renderer without a DOM, so the boundary can be mounted under `node:test`.
const renderer = createRenderer<FakeNode, FakeNode>({
  createElement: (type) => node(type),
  createText: (text) => node("#text", text),
  createComment: (text) => node("#comment", text),
  setText: (target, text) => {
    target.text = text;
  },
  setElementText: (target, text) => {
    target.text = text;
  },
  insert: (child, parent, anchor) => {
    child.parent?.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = parent;
    const at = anchor ? parent.children.indexOf(anchor) : -1;
    parent.children.splice(at === -1 ? parent.children.length : at, 0, child);
  },
  remove: (child) => {
    child.parent?.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = null;
  },
  parentNode: (child) => child.parent,
  nextSibling: (child) => child.parent?.children[child.parent.children.indexOf(child) + 1] ?? null,
  patchProp: () => undefined,
});

const ctx = {
  pluginId: "poll",
  version: "1.0.0",
  api: {},
  t: (k: string) => k,
  locale: { value: "en" },
};

function mount(component: Component, extra: Record<string, unknown> = {}) {
  const failures: unknown[] = [];
  const root = node("root");
  const app = renderer.createApp({
    render: () =>
      h(PluginBoundary, {
        pluginId: "poll",
        component,
        ctx: ctx as never,
        onFailed: (error: unknown) => failures.push(error),
        ...extra,
      }),
  });
  app.config.errorHandler = (cause) => {
    throw new Error("the error escaped the boundary", { cause });
  };
  app.mount(root);
  return { root, failures };
}

const render = (node: FakeNode): string =>
  node.type === "#text" ? node.text : node.text + node.children.map(render).join("");

describe("PluginBoundary", () => {
  const Throwing: FunctionalComponent = () => {
    throw new Error("boom");
  };
  const Fine: FunctionalComponent = () => h("span", "fine");

  it("renders the fallback and emits failed once when the child throws", async () => {
    const originalError = console.error;
    console.error = () => undefined;
    try {
      const { root, failures } = mount(Throwing, { fallback: () => h("em", "unavailable") });
      await nextTick();
      assert.equal(failures.length, 1);
      assert.match(String(failures[0]), /boom/);
      assert.equal(
        root.children.some((c) => c.type === "em"),
        true,
      );
    } finally {
      console.error = originalError;
    }
  });

  it("renders nothing without a fallback and still emits failed", async () => {
    const originalError = console.error;
    console.error = () => undefined;
    try {
      const { root, failures } = mount(Throwing);
      await nextTick();
      assert.equal(failures.length, 1);
      assert.equal(
        root.children.some((c) => c.type === "em"),
        false,
      );
    } finally {
      console.error = originalError;
    }
  });

  it("renders the child and never emits failed when nothing throws", () => {
    const { root, failures } = mount(Fine, { fallback: () => h("em", "unavailable") });
    assert.equal(failures.length, 0);
    assert.equal(
      root.children.some((c) => c.type === "span"),
      true,
    );
    assert.equal(
      root.children.some((c) => c.type === "em"),
      false,
    );
    assert.equal(render(root).includes("fine"), true);
  });
});
