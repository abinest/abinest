import type { PluginAppCtx, PluginDefinition } from "../src/index.js";

export const plugin: PluginDefinition = {
  start(app) {
    const typed: PluginAppCtx = app;
    typed.routes.register({
      method: "GET",
      path: "/board",
      handle(req) {
        return req.auth.user?.userId;
      },
    });
    typed.commands.register({
      name: "board",
      handle(cmd) {
        return cmd.roomId;
      },
    });
    typed.realtime.registerChannel({
      name: "board",
      authorize(ctx) {
        return ctx.key !== null;
      },
    });
  },
  stop() {
    return undefined;
  },
};
