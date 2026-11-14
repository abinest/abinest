import { PLUGIN_CONTEXT_KEY, type PanelPluginRuntimeCtx } from "@abinest/plugin-sdk-panel";
import {
  defineComponent,
  h,
  onErrorCaptured,
  provide,
  ref,
  type Component,
  type PropType,
} from "vue";

/**
 * Renders one plugin component with its plugin context provided. The first error from the
 * component or its descendants hides it and stops propagation, so the host page keeps working.
 */
export default defineComponent({
  name: "PluginBoundary",
  props: {
    pluginId: { type: String, required: true },
    component: { type: Object as PropType<Component>, required: true },
    ctx: { type: Object as PropType<PanelPluginRuntimeCtx>, required: true },
    componentProps: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  },
  setup(props) {
    const failed = ref(false);
    provide(PLUGIN_CONTEXT_KEY, props.ctx);
    onErrorCaptured((error) => {
      console.error(`[plugin:${props.pluginId}] component failed`, error);
      failed.value = true;
      return false;
    });
    return () => (failed.value ? null : h(props.component, props.componentProps));
  },
});
