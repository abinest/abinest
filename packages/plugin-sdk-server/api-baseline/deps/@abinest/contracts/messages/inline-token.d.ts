import MarkdownIt from "markdown-it";
/**
 * Inline token grammar for stored message bodies: `<kind:id>`.
 * The tokenizer is a markdown-it rule so the API index, the panel renderer and the
 * editor agree on which sequences are tokens (code spans and blocks never hold one).
 */
export declare const INLINE_TOKEN_KINDS: readonly ["mention", "command", "plugin"];
export type InlineTokenKind = (typeof INLINE_TOKEN_KINDS)[number];
export declare const EVERYONE_MENTION_ID = "everyone";
export declare const INLINE_TOKEN_PATTERN: RegExp;
export interface InlineToken {
    /** Any kind matching the grammar, known or not. */
    kind: string;
    id: string;
    /** The exact source text of the token. */
    raw: string;
}
export interface LeadingCommand {
    name: string;
    args: string;
}
export declare function isKnownInlineTokenKind(kind: string): kind is InlineTokenKind;
export declare function serializeInlineToken(kind: InlineTokenKind, id: string): string;
/** markdown-it plugin: emits one `inline_token` per grammar match. */
export declare function inlineTokens(md: InstanceType<typeof MarkdownIt>): void;
declare const tokenizer: import("markdown-it", { with: { "resolution-mode": "import" } }).MarkdownIt;
/** Parsed block tokens for a body, sharing this module's rules (used by previews). */
export declare function parseMessageBlocks(body: string): ReturnType<typeof tokenizer.parse>;
/** Every token outside code, in appearance order (duplicates kept). */
export declare function extractInlineTokens(body: string): InlineToken[];
/** The command a body invokes: a `command` token that starts the body. */
export declare function parseLeadingCommand(body: string): LeadingCommand | undefined;
export {};
