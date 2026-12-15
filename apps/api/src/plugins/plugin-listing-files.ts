import { join, resolve, sep } from "node:path";
import { Readable } from "node:stream";

import {
  ErrorCode,
  PLUGIN_ID_PATTERN,
  PLUGIN_LISTING_LIMITS,
  detectPluginImageType,
} from "@abinest/contracts";
import { Inject, Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type ServedFile } from "../common/serve-file.decorator";
import { AppConfigService } from "../config/app-config.service";
import { PluginInstallSource } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

import { PLUGIN_HOST_VERSIONS } from "./host-versions";
import { readLocalListingFile, scanLocalListing } from "./plugin-local-listing";
import { buildCatalog } from "./plugin-registry.catalog";
import { PluginRegistryClient } from "./plugin-registry.client";
import { type ListingFiles, type PluginHostVersions } from "./plugins.types";

const REGISTRY_CACHE_CONTROL = "private, max-age=86400";
const LOCAL_CACHE_CONTROL = "private, no-cache";
const POSITION = /^(0|[1-9]\d{0,2})$/;

interface ListingBytes {
  bytes: Buffer;
  cacheControl: string;
}

/**
 * Serves the icon, screenshots and changelog of a plugin: the ones the registry index lists, or
 * the ones in the plugin's own folder when it is installed as LOCAL. The path always comes from
 * the index or from the folder scan, never from the request, so a caller cannot read other files.
 */
@Injectable()
export class PluginListingFiles {
  constructor(
    private readonly registry: PluginRegistryClient,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Inject(PLUGIN_HOST_VERSIONS) private readonly versions: PluginHostVersions,
  ) {}

  icon(pluginId: string): Promise<ServedFile> {
    return this.image(pluginId, (files) => files.icon, PLUGIN_LISTING_LIMITS.iconBytes);
  }

  screenshot(pluginId: string, position: string): Promise<ServedFile> {
    const index = POSITION.test(position) ? Number(position) : -1;
    return this.image(
      pluginId,
      (files) => files.screenshots[index],
      PLUGIN_LISTING_LIMITS.screenshotBytes,
    );
  }

  async changelog(pluginId: string): Promise<ServedFile> {
    const file = await this.read(
      pluginId,
      (files) => files.changelog,
      PLUGIN_LISTING_LIMITS.changelogBytes,
    );
    // Markdown can hold HTML, so the browser must never render this response itself.
    return served(file, "text/plain; charset=utf-8");
  }

  private async image(
    pluginId: string,
    pick: (files: ListingFiles) => string | null | undefined,
    maxBytes: number,
  ): Promise<ServedFile> {
    const file = await this.read(pluginId, pick, maxBytes);
    const type = detectPluginImageType(file.bytes);
    if (type === null) {
      throw new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED, {
        detail: "The plugin listing file is not a PNG or WebP image.",
      });
    }
    return served(file, type);
  }

  private async read(
    pluginId: string,
    pick: (files: ListingFiles) => string | null | undefined,
    maxBytes: number,
  ): Promise<ListingBytes> {
    const row = await this.prisma.pluginInstall.findUnique({
      where: { pluginId },
      select: { source: true },
    });
    return row?.source === PluginInstallSource.LOCAL
      ? this.readLocal(pluginId, pick, maxBytes)
      : this.readPublished(pluginId, pick, maxBytes);
  }

  private async readLocal(
    pluginId: string,
    pick: (files: ListingFiles) => string | null | undefined,
    maxBytes: number,
  ): Promise<ListingBytes> {
    const root = resolve(this.config.pluginsDir);
    const folder = resolve(root, pluginId);
    if (!PLUGIN_ID_PATTERN.test(pluginId) || !folder.startsWith(root + sep)) {
      throw new AppException(ErrorCode.NOT_FOUND);
    }
    const path = pick(await scanLocalListing(folder));
    if (!path) {
      throw new AppException(ErrorCode.NOT_FOUND);
    }
    return {
      bytes: await readLocalListingFile(join(folder, path), maxBytes),
      cacheControl: LOCAL_CACHE_CONTROL,
    };
  }

  private async readPublished(
    pluginId: string,
    pick: (files: ListingFiles) => string | null | undefined,
    maxBytes: number,
  ): Promise<ListingBytes> {
    const catalog = buildCatalog(await this.registry.getIndex(), this.versions);
    const files = catalog.get(pluginId)?.listingFiles;
    const path = files ? pick(files) : null;
    if (!path) {
      throw new AppException(ErrorCode.NOT_FOUND);
    }
    return {
      bytes: await this.registry.readFile(path, maxBytes),
      cacheControl: REGISTRY_CACHE_CONTROL,
    };
  }
}

function served({ bytes, cacheControl }: ListingBytes, contentType: string): ServedFile {
  return {
    body: Readable.from(bytes),
    contentType,
    byteSize: bytes.length,
    cacheControl,
  };
}
