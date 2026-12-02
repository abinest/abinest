import { ErrorCode } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../../common/errors/app.exception";
import { type MailTemplate, type MailTemplateId } from "../mail.types";

import { emailVerificationMailTemplate } from "./email-verification/email-verification.template";
import { notificationMailTemplate } from "./notification/notification.template";
import { passwordResetMailTemplate } from "./password-reset/password-reset.template";
import { systemTestMailTemplate } from "./system-test/system-test.template";

/** Lookup table for mail templates (one folder per template under `templates/`). */
@Injectable()
export class MailTemplateRegistry {
  private readonly templates = new Map<MailTemplateId, MailTemplate>([
    [notificationMailTemplate.id, notificationMailTemplate],
    [systemTestMailTemplate.id, systemTestMailTemplate],
    [emailVerificationMailTemplate.id, emailVerificationMailTemplate],
    [passwordResetMailTemplate.id, passwordResetMailTemplate],
  ]);

  get(id: MailTemplateId): MailTemplate {
    const template = this.templates.get(id);
    if (!template) {
      throw new AppException(ErrorCode.MAIL_TEMPLATE_NOT_FOUND, {
        detail: `Mail template "${id}" is not registered.`,
      });
    }
    return template;
  }
}
