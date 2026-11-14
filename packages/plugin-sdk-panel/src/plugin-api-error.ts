export class PluginApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "PluginApiError";
    this.status = status;
    this.code = code;
  }
}
