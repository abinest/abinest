import { Injectable } from "@nestjs/common";

import { type MessageCreateGuard, type MessageCreateGuardInput } from "./messages.types";

/** Extension point so other modules can veto a create without the messages layer knowing why. */
@Injectable()
export class MessageCreateGuards {
  private readonly guards: MessageCreateGuard[] = [];

  register(guard: MessageCreateGuard): void {
    this.guards.push(guard);
  }

  async assertCanCreate(input: MessageCreateGuardInput): Promise<void> {
    for (const guard of this.guards) {
      await guard.assertCanCreate(input);
    }
  }
}
