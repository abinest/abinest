import Handlebars from "handlebars";

const htmlCache = new Map<string, Handlebars.TemplateDelegate>();
const textCache = new Map<string, Handlebars.TemplateDelegate>();

/**
 * Render a Handlebars template with HTML escaping (safe for MJML/HTML bodies).
 * Use `{{{var}}}` in the template only for trusted raw fragments.
 */
export function renderHtmlTemplate(source: string, vars: Record<string, unknown>): string {
  let template = htmlCache.get(source);
  if (!template) {
    template = Handlebars.compile(source);
    htmlCache.set(source, template);
  }
  return template(vars);
}

/**
 * Render a Handlebars template without HTML escaping (plain-text email parts).
 */
export function renderTextTemplate(source: string, vars: Record<string, unknown>): string {
  let template = textCache.get(source);
  if (!template) {
    template = Handlebars.compile(source, { noEscape: true });
    textCache.set(source, template);
  }
  return template(vars);
}
