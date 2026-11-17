import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PluginBuildError } from "../src/errors.js";
import { sharedDepsPlugin, sharedModuleCode } from "../src/panel-shared-deps.js";

describe("sharedModuleCode", () => {
  it("re-exports valid identifiers from the host global", () => {
    const code = sharedModuleCode("vue", ["ref", "h", "default", "__esModule", "not-valid"]);
    assert.match(code, /^const m = globalThis\.__ABINEST__\.vue;/);
    assert.match(code, /export const h = m\.h;/);
    assert.match(code, /export const ref = m\.ref;/);
    assert.doesNotMatch(code, /default|__esModule|not-valid/);
  });

  it("reads naive-ui from the naiveUi global", () => {
    assert.match(sharedModuleCode("naiveUi", ["NButton"]), /__ABINEST__\.naiveUi;/);
  });
});

describe("sharedDepsPlugin", () => {
  type Resolve = (this: unknown, id: string) => unknown;
  const plugin = sharedDepsPlugin(process.cwd());
  const resolveId = plugin.resolveId as Resolve;

  it("maps vue and naive-ui to virtual modules", () => {
    assert.equal(typeof resolveId.call({}, "vue"), "string");
    assert.equal(typeof resolveId.call({}, "naive-ui"), "string");
  });

  it("leaves other imports alone", () => {
    assert.equal(resolveId.call({}, "@lucide/vue"), null);
    assert.equal(resolveId.call({}, "./Foo.vue"), null);
  });

  it("rejects vue sub-path and @vue packages", () => {
    assert.throws(() => resolveId.call({}, "@vue/reactivity"), PluginBuildError);
    assert.throws(() => resolveId.call({}, "vue/server-renderer"), PluginBuildError);
  });
});
