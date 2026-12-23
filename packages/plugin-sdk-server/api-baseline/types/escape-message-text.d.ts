/**
 * Escapes text so it renders literally in a message body: every ASCII punctuation
 * character gets a backslash, so `<mention:everyone>` or `**x**` can never become a token or markup.
 */
export declare function escapeMessageText(text: string): string;
