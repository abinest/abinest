export declare const PLUGIN_HTTP_ERROR_STATUSES: readonly [400, 403, 404, 409, 422];
export type PluginHttpErrorStatus = (typeof PLUGIN_HTTP_ERROR_STATUSES)[number];
declare const BRAND: unique symbol;
/** A deliberate rejection from a plugin route; the host maps it to `PLUGIN_REJECTED` + `pluginCode`. */
export declare class PluginHttpError extends Error {
    readonly [BRAND] = true;
    readonly status: PluginHttpErrorStatus;
    readonly code: string;
    constructor(status: PluginHttpErrorStatus, code: string, message?: string);
}
/** Brand check that holds for errors from another SDK copy or rebuilt from a worker message. */
export declare function isPluginHttpError(value: unknown): value is PluginHttpError;
export {};
