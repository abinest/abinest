import { Readable } from "node:stream";

import { ErrorCode, PLUGIN_LISTING_LIMITS, detectPluginImageType } from "@abinest/contracts";
import { Inject, Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type ServedFile } from "../common/serve-file.decorator";

import { PLUGIN_HOST_VERSIONS } from "./host-versions";
import { buildCatalog } from "./plugin-registry.catalog";
import { PluginRegistryClient } from "./plugin-registry.client";
import { type ListingFiles, type PluginHostVersions } from "./plugins.types";

const CACHE_CONTROL = "private, max-age=86400";
const POSITION = /^(0|[1-9]\d{0,2})$/;

/**
 * Serves the icon, screenshots and changelog that the registry index lists. The path always comes
 * from the index, never from the request, so a caller cannot read other files of the repository.
 */
@Injectable()
export class PluginListingFiles {
  constructor(
    private readonly registry: PluginRegistryClient,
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
    const bytes = await this.read(
      pluginId,
      (files) => files.changelog,
      PLUGIN_LISTING_LIMITS.changelogBytes,
    );
    // Markdown can hold HTML, so the browser must never render this response itself.
    return served(bytes, "text/plain; charset=utf-8");
  }

  private async image(
    pluginId: string,
    pick: (files: ListingFiles) => string | null | undefined,
    maxBytes: number,
  ): Promise<ServedFile> {
    const bytes = await this.read(pluginId, pick, maxBytes);
    const type = detectPluginImageType(bytes);
    if (type === null) {
      throw new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED, {
        detail: "The plugin listing file is not a PNG or WebP image.",
      });
    }
    return served(bytes, type);
  }

  private async read(
    pluginId: string,
    pick: (files: ListingFiles) => string | null | undefined,
    maxBytes: number,
  ): Promise<Buffer> {
    const catalog = buildCatalog(await this.registry.getIndex(), this.versions);
    const files = catalog.get(pluginId)?.listingFiles;
    const path = files ? pick(files) : null;
    if (!path) {
      throw new AppException(ErrorCode.NOT_FOUND);
    }
    return this.registry.readFile(path, maxBytes);
  }
}

function served(bytes: Buffer, contentType: string): ServedFile {
  return {
    body: Readable.from(bytes),
    contentType,
    byteSize: bytes.length,
    cacheControl: CACHE_CONTROL,
  };
}
