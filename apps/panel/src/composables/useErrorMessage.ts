import { useI18n } from "vue-i18n";

import { normalizeError } from "@/lib/problem-detail";

/**
 * Maps any thrown value to a translated message via the shared `ErrorCode`
 * contract. Callers render the string in the page flow. Never returns raw
 * server strings.
 */
export function useErrorMessage() {
  const { t } = useI18n();

  function messageFor(error: unknown): string {
    const { code } = normalizeError(error);
    return t(`errors.${code}`);
  }

  return { messageFor };
}
