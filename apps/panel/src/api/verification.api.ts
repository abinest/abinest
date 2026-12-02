import {
  type ConfirmEmailVerificationInput,
  type PublicUser,
  publicUserSchema,
} from "@abinest/contracts";

import { http } from "./http";

export const verificationApi = {
  async confirmEmail(input: ConfirmEmailVerificationInput): Promise<PublicUser> {
    const { data } = await http.post<unknown>("/verification/email/confirm", input);
    return publicUserSchema.parse(data);
  },

  async resendEmail(): Promise<void> {
    await http.post("/verification/email/resend");
  },
};
