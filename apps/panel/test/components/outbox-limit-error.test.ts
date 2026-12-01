import { flushPromises } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { queryClient } from "@/plugins/query";
import { useAuthStore } from "@/stores/auth.store";
import { useOutboxStore } from "@/stores/outbox.store";

function rejection(code: string): AxiosError {
  const response = {
    status: 422,
    data: {
      type: "about:blank",
      title: "Unprocessable Entity",
      status: 422,
      detail: "Rejected.",
      code,
      traceId: "trace-1",
    },
  } as AxiosResponse;
  return new AxiosError("rejected", undefined, undefined, undefined, response);
}

describe("outbox limit errors", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "user-a", email: "a@example.com", name: "A" } as never);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it.each([
    ["TOO_MANY_ATTACHMENTS", 1],
    ["VALIDATION_FAILED", 0],
  ])("on %s reads the public settings again %i time(s)", async (code, times) => {
    vi.spyOn(messagesApi, "createChat").mockRejectedValue(rejection(code));
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const outbox = useOutboxStore();

    outbox.enqueue({ kind: "chat", roomId: "r1", body: "hi", fileIds: ["file-1"] });
    await flushPromises();

    expect(outbox.items[0]).toMatchObject({ status: "failed", errorCode: code });
    expect(invalidate).toHaveBeenCalledTimes(times);
    if (times > 0) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.system.public });
    }
  });
});
