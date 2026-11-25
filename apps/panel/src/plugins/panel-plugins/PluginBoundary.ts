import { PLUGIN_CONTEXT_KEY, type PanelPluginRuntimeCtx } from "@abinest/plugin-sdk-panel";
import {
  defineComponent,
  h,
  onErrorCaptured,
  provide,
  ref,
  type Component,
  type PropType,
  type VNodeChild,
} from "vue";

/**
 * Renders one plugin component with its plugin context provided. The first error from the
 * component or its descendants replaces it with `fallback` (or nothing) and stops propagation, so
 * the host page keeps working. `failed` is emitted once, for that first error.
 */
export default defineComponent({
  name: "PluginBoundary",
  props: {
    pluginId: { type: String, required: true },
    component: { type: Object as PropType<Component>, required: true },
    ctx: { type: Object as PropType<PanelPluginRuntimeCtx>, required: true },
    componentProps: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
    fallback: { type: Function as PropType<() => VNodeChild>, default: undefined },
  },
  emits: {
    failed: (_error: unknown) => true,
  },
  setup(props, { emit }) {
    const failed = ref(false);
    provide(PLUGIN_CONTEXT_KEY, props.ctx);
    onErrorCaptured((error) => {
      if (!failed.value) {
        console.error(`[plugin:${props.pluginId}] component failed`, error);
        failed.value = true;
        emit("failed", error);
      }
      return false;
    });
    return () => {
      if (!failed.value) {
        return h(props.component, props.componentProps);
      }
      return props.fallback?.() ?? null;
    };
  },
});
