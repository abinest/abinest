export declare const MESSAGE_PREVIEW_MAX_LENGTH = 80;
/**
 * One plain-text line for banners, quoted rows and search results: markdown marks are dropped,
 * tokens are shown as `@label` / `/command` / `[kind]`, and only the first non-empty line is kept.
 * `labels` maps user ids to display names; an unknown id falls back to the id itself.
 * `embedKinds` maps plugin embed ids to their kind; an unknown embed shows as `[plugin]`.
 */
export declare function messagePreview(body: string, labels?: Readonly<Record<string, string>>, maxLength?: number, embedKinds?: Readonly<Record<string, string>>): string;
