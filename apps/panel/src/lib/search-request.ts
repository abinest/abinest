import { type GlobalSearchQuery } from "@abinest/contracts";

/** Limits are strings so a numeric `0` is not dropped by query serialization. */
export function searchRequestParams(params: GlobalSearchQuery): Record<string, string> {
  const query: Record<string, string> = {
    q: params.q,
    peopleLimit: String(params.peopleLimit),
    roomsLimit: String(params.roomsLimit),
    messagesLimit: String(params.messagesLimit),
    filesLimit: String(params.filesLimit),
  };
  if (params.peopleCursor) {
    query.peopleCursor = params.peopleCursor;
  }
  if (params.roomsCursor) {
    query.roomsCursor = params.roomsCursor;
  }
  if (params.messagesCursor) {
    query.messagesCursor = params.messagesCursor;
  }
  if (params.filesCursor) {
    query.filesCursor = params.filesCursor;
  }
  return query;
}
