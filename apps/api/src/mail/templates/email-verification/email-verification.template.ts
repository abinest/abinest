import { join } from "node:path";

import { z } from "zod";

import { type MailTemplate } from "../../mail.types";
import { loadTemplateFile } from "../load-template-file";
import { renderHtmlTemplate, renderTextTemplate } from "../render-template";

export const emailVerificationMailVarsSchema = z.object({
  appName: z.string().min(1),
  code: z.string().min(1),
});

const MJML_FILE = "template.mjml";
const TEXT_FILE = "template.txt";

export const emailVerificationMailTemplate: MailTemplate = {
  id: "email-verification",
  file: `email-verification/${MJML_FILE}`,

  render(rawVars) {
    const vars = emailVerificationMailVarsSchema.parse(rawVars);
    return {
      subject: `${vars.appName} verification code`,
      mjml: renderHtmlTemplate(loadTemplateFile(join(__dirname, MJML_FILE)), vars),
      text: renderTextTemplate(loadTemplateFile(join(__dirname, TEXT_FILE)), vars),
    };
  },
};
