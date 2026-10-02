import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

import { normalizeError } from "@/lib/problem-detail";

/**
 * Maps any thrown value to a translated message (via the shared `ErrorCode`
 * contract) and shows it as a toast. Never renders raw server strings.
 */
export function useErrorToast() {
  const { t } = useI18n();

  function messageFor(error: unknown): string {
    const { code } = normalizeError(error);
    return t(`errors.${code}`);
  }

  function show(error: unknown): void {
    toast.error(t("common.error"), {
      description: messageFor(error),
      duration: 5000,
    });
  }

  return { show, messageFor };
}
