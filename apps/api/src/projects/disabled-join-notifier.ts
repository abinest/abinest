import { Injectable } from "@nestjs/common";

import { type JoinJoinedNotice, type JoinNotifier } from "./join-notifier";

/** Used when `NOTIFICATION_ENABLED` is off. Join still succeeds. */
@Injectable()
export class DisabledJoinNotifier implements JoinNotifier {
  joined(_notice: JoinJoinedNotice): Promise<void> {
    return Promise.resolve();
  }
}
