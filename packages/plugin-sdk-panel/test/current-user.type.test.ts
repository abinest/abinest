import type {
  PanelAvatarSize,
  PanelComposerActivation,
  PanelPluginCtx,
  PanelPluginRuntimeCtx,
  PanelUser,
} from "../src/index.js";

declare const ctx: PanelPluginRuntimeCtx;
declare const setupCtx: PanelPluginCtx;
declare const activation: PanelComposerActivation;

const user: PanelUser | null = ctx.me();
// @ts-expect-error the user is null once the session has ended
void ctx.me().id;
const id: string | undefined = ctx.me()?.id;

const activationUser: PanelUser | null = activation.me();

// @ts-expect-error there is no current user during setup
void setupCtx.me;
// @ts-expect-error avatar URLs belong to mounted components, not to setup
void setupCtx.avatarUrl;

declare const serverUser: {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: string | null;
  bot: boolean;
};
const size: PanelAvatarSize = "thumb";
const url: string | null = ctx.avatarUrl(serverUser, size);
if (user) ctx.avatarUrl(user, "sm");
// @ts-expect-error unknown avatar size
ctx.avatarUrl(serverUser, "lg");

void [id, activationUser, url];
