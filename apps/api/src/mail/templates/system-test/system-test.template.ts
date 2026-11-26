import { join } from "node:path";

import { z } from "zod";

import { type MailTemplate } from "../../mail.types";
import { loadTemplateFile } from "../load-template-file";
import { renderHtmlTemplate, renderTextTemplate } from "../render-template";

export const systemTestMailVarsSchema = z.object({
  appName: z.string().min(1),
});

const MJML_FILE = "template.mjml";
const TEXT_FILE = "template.txt";

/** Fixed message sent by the admin "Send test email" action. */
export const systemTestMailTemplate: MailTemplate = {
  id: "system-test",
  file: `system-test/${MJML_FILE}`,

  render(rawVars) {
    const vars = systemTestMailVarsSchema.parse(rawVars);
    return {
      subject: `${vars.appName} test email`,
      mjml: renderHtmlTemplate(loadTemplateFile(join(__dirname, MJML_FILE)), vars),
      text: renderTextTemplate(loadTemplateFile(join(__dirname, TEXT_FILE)), vars),
    };
  },
};
