import { join } from "node:path";

import { z } from "zod";

import { type MailTemplate } from "../../mail.types";
import { loadTemplateFile } from "../load-template-file";
import { renderHtmlTemplate, renderTextTemplate } from "../render-template";

export const passwordResetMailVarsSchema = z.object({
  appName: z.string().min(1),
  code: z.string().min(1),
});

const MJML_FILE = "template.mjml";
const TEXT_FILE = "template.txt";

export const passwordResetMailTemplate: MailTemplate = {
  id: "password-reset",
  file: `password-reset/${MJML_FILE}`,

  render(rawVars) {
    const vars = passwordResetMailVarsSchema.parse(rawVars);
    return {
      subject: `${vars.appName} password reset code`,
      mjml: renderHtmlTemplate(loadTemplateFile(join(__dirname, MJML_FILE)), vars),
      text: renderTextTemplate(loadTemplateFile(join(__dirname, TEXT_FILE)), vars),
    };
  },
};
