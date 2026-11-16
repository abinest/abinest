export class PluginBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PluginBuildError";
  }
}
