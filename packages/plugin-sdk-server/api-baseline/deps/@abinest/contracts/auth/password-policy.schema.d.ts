import { z } from "zod";
export declare const PASSWORD_MIN_LENGTH = 8;
export declare const PASSWORD_MAX_LENGTH = 128;
/** Most history rows the API keeps per user, and the largest `historyCount` an admin can set. */
export declare const PASSWORD_HISTORY_MAX = 24;
export declare const passwordComplexitySchema: z.ZodObject<{
    minLength: z.ZodNumber;
    requireUppercase: z.ZodBoolean;
    requireLowercase: z.ZodBoolean;
    requireDigit: z.ZodBoolean;
    requireSymbol: z.ZodBoolean;
}, z.core.$strict>;
export type PasswordComplexity = z.infer<typeof passwordComplexitySchema>;
export declare const passwordRuleSchema: z.ZodEnum<{
    symbol: "symbol";
    minLength: "minLength";
    uppercase: "uppercase";
    lowercase: "lowercase";
    digit: "digit";
}>;
export type PasswordRule = z.infer<typeof passwordRuleSchema>;
/** Rule ids the API can report: the complexity rules plus the history check only the API can decide. */
export declare const passwordViolationSchema: z.ZodEnum<{
    symbol: "symbol";
    minLength: "minLength";
    uppercase: "uppercase";
    lowercase: "lowercase";
    digit: "digit";
    history: "history";
}>;
export type PasswordViolation = z.infer<typeof passwordViolationSchema>;
/** Returns the ids of the enabled complexity rules that `password` fails. */
export declare function evaluatePasswordPolicy(rules: PasswordComplexity, password: string): PasswordRule[];
