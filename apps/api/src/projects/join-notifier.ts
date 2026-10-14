/** Port so project joins can record notifications without requiring the module. */
export const JOIN_NOTIFIER = Symbol("JOIN_NOTIFIER");

export interface JoinJoinedNotice {
  projectId: string;
  projectSlug: string;
  projectName: string;
  joinedUserId: string;
  joinedUserEmail: string;
  adminUserIds: string[];
}

export interface JoinNotifier {
  joined(notice: JoinJoinedNotice): Promise<void>;
}
