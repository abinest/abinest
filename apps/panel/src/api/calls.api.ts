import {
  type AcceptCallInput,
  type AcceptCallResponse,
  acceptCallResponseSchema,
  type CallLiveList,
  callLiveListSchema,
  type CallsConfig,
  callsConfigSchema,
  type CallView,
  callViewSchema,
  type StartCallResponse,
  startCallResponseSchema,
} from "@abinest/contracts";

import { http } from "./http";

function callPath(callId: string, action: "accept" | "decline" | "hangup"): string {
  return `/calls/${encodeURIComponent(callId)}/${action}`;
}

export const callsApi = {
  async config(): Promise<CallsConfig> {
    const { data } = await http.get<unknown>("/calls/config");
    return callsConfigSchema.parse(data);
  },

  async live(): Promise<CallLiveList> {
    const { data } = await http.get<unknown>("/calls/live");
    return callLiveListSchema.parse(data);
  },

  async start(roomId: string): Promise<StartCallResponse> {
    const { data } = await http.post<unknown>(`/rooms/${encodeURIComponent(roomId)}/calls`, {});
    return startCallResponseSchema.parse(data);
  },

  async accept(callId: string, input: AcceptCallInput = {}): Promise<AcceptCallResponse> {
    const { data } = await http.post<unknown>(callPath(callId, "accept"), input);
    return acceptCallResponseSchema.parse(data);
  },

  async decline(callId: string): Promise<CallView> {
    const { data } = await http.post<unknown>(callPath(callId, "decline"));
    return callViewSchema.parse(data);
  },

  async hangUp(callId: string): Promise<CallView> {
    const { data } = await http.post<unknown>(callPath(callId, "hangup"));
    return callViewSchema.parse(data);
  },
};
