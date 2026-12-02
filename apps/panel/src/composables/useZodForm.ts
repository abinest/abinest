import { type FormItemRule } from "naive-ui";
import { useI18n } from "vue-i18n";
import { type ZodType } from "zod";

export type ValidationField =
  | "email"
  | "password"
  | "currentPassword"
  | "newPassword"
  | "name"
  | "code"
  | "description"
  | "message"
  | "threadTitle";

/** Maps a contract schema to an n-form rule. Never surfaces Zod's built-in issue text. */
export function useZodFieldRule(schema: ZodType, field: ValidationField): FormItemRule {
  const { t } = useI18n();

  return {
    trigger: ["blur", "input"],
    validator(_rule, value: unknown) {
      if (schema.safeParse(value).success) {
        return true;
      }
      return new Error(t(`validation.${field}`));
    },
  };
}
