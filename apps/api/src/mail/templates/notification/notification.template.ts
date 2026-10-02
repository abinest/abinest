import { join } from "node:path";

import { z } from "zod";

import { type MailTemplate } from "../../mail.types";
import { loadTemplateFile } from "../load-template-file";
import { renderHtmlTemplate, renderTextTemplate } from "../render-template";

export const notificationMailVarsSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  appName: z.string().min(1),
});

export type NotificationMailVars = z.infer<typeof notificationMailVarsSchema>;

const MJML_FILE = "template.mjml";
const TEXT_FILE = "template.txt";

/** Generic notification email used by the notification email channel. */
export const notificationMailTemplate: MailTemplate = {
  id: "notification",
  file: `notification/${MJML_FILE}`,

  render(rawVars) {
    const vars = notificationMailVarsSchema.parse(rawVars);
    return {
      subject: vars.title,
      mjml: renderHtmlTemplate(loadTemplateFile(join(__dirname, MJML_FILE)), vars),
      text: renderTextTemplate(loadTemplateFile(join(__dirname, TEXT_FILE)), vars),
    };
  },
};
