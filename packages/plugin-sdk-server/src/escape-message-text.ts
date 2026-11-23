/**
 * Escapes text so it renders literally in a message body: every ASCII punctuation
 * character gets a backslash, so `<mention:everyone>` or `**x**` can never become a token or markup.
 */
export function escapeMessageText(text: string): string {
  return text.replace(/[!-/:-@[-`{-~]/g, "\\$&");
}
