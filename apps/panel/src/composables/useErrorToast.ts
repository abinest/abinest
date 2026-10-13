import { useMessage } from "naive-ui";
import { h } from "vue";
import { useI18n } from "vue-i18n";

import { normalizeError } from "@/lib/problem-detail";

/**
 * Maps any thrown value to a translated message (via the shared `ErrorCode`
 * contract) and shows it as a message. Never renders raw server strings.
 */
export function useErrorToast() {
  const { t } = useI18n();
  const message = useMessage();

  function messageFor(error: unknown): string {
    const { code } = normalizeError(error);
    return t(`errors.${code}`);
  }

  function show(error: unknown): void {
    const detail = messageFor(error);
    message.error(() => h("div", [h("strong", t("common.error")), h("div", detail)]), {
      duration: 5000,
    });
  }

  return { show, messageFor };
}
