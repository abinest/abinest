import { definePlugin } from "@app/plugin-sdk-server";

export default definePlugin({
  start(app) {
    app.routes.register({
      method: "GET",
      path: "/ping",
      auth: "session",
      handle: (req) => {
        const user = req.auth.user;
        if (!user) {
          throw new Error("session route missing user");
        }
        app.log.info(`[PING]: ping from ${user.userId}`);
        return { userId: user.userId };
      },
    });
    app.commands.register({
      name: "hello",
      handle: (cmd) => {
        app.log.info(`[HELLO]: hello from ${cmd.userId}`);
        return app.messages.send({ roomId: cmd.roomId, body: "Hello @everyone" });
      },
    });
  },
});
