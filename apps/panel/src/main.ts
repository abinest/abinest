import { createPinia } from "pinia";
import { createApp } from "vue";

import App from "@/App.vue";
import { i18n } from "@/plugins/i18n";
import { registerQuery } from "@/plugins/query";
import { router } from "@/router";

import "@/style.css";
import "@/components/rooms/code-highlight.css";

const app = createApp(App);

app.use(createPinia());
app.use(i18n);
app.use(router);
registerQuery(app);

app.mount("#app");
