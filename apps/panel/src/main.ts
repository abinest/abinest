import { createPinia } from "pinia";
import { createApp } from "vue";

import App from "@/App.vue";
import { limitViewportScaleOnIos } from "@/lib/ios-viewport";
import { recoverFromStaleBuild } from "@/lib/stale-build";
import { i18n } from "@/plugins/i18n";
import { registerQuery } from "@/plugins/query";
import { router } from "@/router";

import "@/style.css";
import "@/components/rooms/code-highlight.css";

limitViewportScaleOnIos(
  navigator,
  document.querySelector<HTMLMetaElement>('meta[name="viewport"]'),
);

const app = createApp(App);

app.use(createPinia());
app.use(i18n);
// Before the router starts, so that its first navigation is recorded too.
recoverFromStaleBuild(router);
app.use(router);
registerQuery(app);

app.mount("#app");
