export class ApiBaselineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiBaselineError";
  }
}
