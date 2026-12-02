import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
/** Most history rows the API keeps per user, and the largest `historyCount` an admin can set. */
export const PASSWORD_HISTORY_MAX = 24;

export const passwordComplexitySchema = z
  .object({
    minLength: z.number().int().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
    requireUppercase: z.boolean(),
    requireLowercase: z.boolean(),
    requireDigit: z.boolean(),
    requireSymbol: z.boolean(),
  })
  .strict();

export type PasswordComplexity = z.infer<typeof passwordComplexitySchema>;

export const passwordRuleSchema = z.enum([
  "minLength",
  "uppercase",
  "lowercase",
  "digit",
  "symbol",
]);

export type PasswordRule = z.infer<typeof passwordRuleSchema>;

/** Rule ids the API can report: the complexity rules plus the history check only the API can decide. */
export const passwordViolationSchema = z.enum([...passwordRuleSchema.options, "history"]);

export type PasswordViolation = z.infer<typeof passwordViolationSchema>;

const UPPERCASE = /\p{Lu}/u;
const LOWERCASE = /\p{Ll}/u;
const DIGIT = /[0-9]/;
const SYMBOL = /[^\p{L}0-9\s]/u;

/** Returns the ids of the enabled complexity rules that `password` fails. */
export function evaluatePasswordPolicy(
  rules: PasswordComplexity,
  password: string,
): PasswordRule[] {
  const failed: PasswordRule[] = [];
  if (password.length < rules.minLength) {
    failed.push("minLength");
  }
  if (rules.requireUppercase && !UPPERCASE.test(password)) {
    failed.push("uppercase");
  }
  if (rules.requireLowercase && !LOWERCASE.test(password)) {
    failed.push("lowercase");
  }
  if (rules.requireDigit && !DIGIT.test(password)) {
    failed.push("digit");
  }
  if (rules.requireSymbol && !SYMBOL.test(password)) {
    failed.push("symbol");
  }
  return failed;
}
