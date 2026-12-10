import { type PluginAppCtx } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { type HostFns } from "./worker/plugin-worker.protocol";

type PluginLookupHandlers = Pick<
  HostFns,
  | "lookupUsers"
  | "searchUsers"
  | "getProject"
  | "listProjectMembers"
  | "getRoom"
  | "listRoomParticipants"
>;

type Users = PluginAppCtx["users"];
type Projects = PluginAppCtx["projects"];
type Rooms = PluginAppCtx["rooms"];

/** Host-owned port: plugins read users, projects and rooms without the host knowing the lookup service. */
@Injectable()
export class PluginLookupGateway {
  private handlers: PluginLookupHandlers | undefined;

  configure(handlers: PluginLookupHandlers): void {
    this.handlers = handlers;
  }

  lookupUsers(...args: Parameters<Users["get"]>): ReturnType<Users["get"]> {
    return this.requireHandlers().lookupUsers(...args);
  }

  searchUsers(...args: Parameters<Users["search"]>): ReturnType<Users["search"]> {
    return this.requireHandlers().searchUsers(...args);
  }

  getProject(...args: Parameters<Projects["get"]>): ReturnType<Projects["get"]> {
    return this.requireHandlers().getProject(...args);
  }

  listProjectMembers(...args: Parameters<Projects["members"]>): ReturnType<Projects["members"]> {
    return this.requireHandlers().listProjectMembers(...args);
  }

  getRoom(...args: Parameters<Rooms["get"]>): ReturnType<Rooms["get"]> {
    return this.requireHandlers().getRoom(...args);
  }

  listRoomParticipants(
    ...args: Parameters<Rooms["participants"]>
  ): ReturnType<Rooms["participants"]> {
    return this.requireHandlers().listRoomParticipants(...args);
  }

  private requireHandlers(): PluginLookupHandlers {
    if (!this.handlers) {
      throw new Error("plugin lookups are not configured");
    }
    return this.handlers;
  }
}
