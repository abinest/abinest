import { definePanelPlugin } from "@abinest/plugin-sdk-panel";

import HelloRoomButton from "./HelloRoomButton.vue";

export default definePanelPlugin({
  setup(ctx) {
    ctx.slots.register("room.header.actions", HelloRoomButton);
  },
});
