import { type PasswordViolation, passwordViolationSchema } from "@abinest/contracts";

import { normalizeError } from "@/lib/problem-detail";

/** The failed rule ids of a `PASSWORD_POLICY_VIOLATION` response; empty for any other error. */
export function passwordViolationsOf(error: unknown): PasswordViolation[] {
  const { code, problem } = normalizeError(error);
  if (code !== "PASSWORD_POLICY_VIOLATION") {
    return [];
  }
  return (problem?.errors ?? []).flatMap((entry) => {
    const parsed = passwordViolationSchema.safeParse(entry.message);
    return parsed.success ? [parsed.data] : [];
  });
}
