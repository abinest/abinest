export class PluginApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  /** The plugin's own code, present with a `PLUGIN_REJECTED` response. */
  readonly pluginCode: string | undefined;

  constructor(message: string, status: number, code?: string, pluginCode?: string) {
    super(message);
    this.name = "PluginApiError";
    this.status = status;
    this.code = code;
    this.pluginCode = pluginCode;
  }
}
