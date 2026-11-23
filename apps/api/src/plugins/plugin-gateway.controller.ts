import { ErrorCode, type AuthUser } from "@abinest/contracts";
import { All, Controller, Param, Req } from "@nestjs/common";
import { type Request } from "express";

import { SID_COOKIE } from "../auth/auth-cookies";
import { Public } from "../auth/decorators/public.decorator";
import { SessionService } from "../auth/session.service";
import { AppException } from "../common/errors/app.exception";

import { PluginRouteAccess, type PluginRouteTarget } from "./plugin-route-access";
import { PluginRouteRegistry } from "./plugin-route-registry";

@Public()
@Controller("ext")
export class PluginGatewayController {
  constructor(
    private readonly routes: PluginRouteRegistry,
    private readonly sessions: SessionService,
    private readonly access: PluginRouteAccess,
  ) {}

  @All(":pluginId/*path")
  async dispatch(
    @Param("pluginId") pluginId: string,
    @Param("path") rest: string | string[] | undefined,
    @Req() req: Request,
  ): Promise<unknown> {
    const path = normalizePluginPath(rest);
    const route = this.routes.lookup(pluginId, req.method, path);
    if (!route) {
      throw new AppException(ErrorCode.NOT_FOUND);
    }

    let user: AuthUser | null = null;
    if (route.auth === "session") {
      const cookies = req.cookies as Record<string, string | undefined> | undefined;
      const session = await this.sessions.authenticate(cookies?.[SID_COOKIE]);
      user = { userId: session.userId, email: session.email, role: session.role };
    }

    const target: PluginRouteTarget = user
      ? await this.access.resolve(route, user, req)
      : { room: null, embed: null };

    const result: unknown = await route.handle({
      auth: { user },
      query: req.query,
      body: req.body,
      room: target.room,
      embed: target.embed,
    });
    return result ?? {};
  }
}

function normalizePluginPath(rest: string | string[] | undefined): string {
  if (Array.isArray(rest)) {
    return rest.length === 0 ? "/" : `/${rest.join("/")}`;
  }
  if (!rest || rest === "") {
    return "/";
  }
  return rest.startsWith("/") ? rest : `/${rest}`;
}
