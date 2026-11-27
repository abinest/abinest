---
"@abinest/contracts": minor
---

Contracts for 1:1 voice calls.

- New call schemas: call view, media connection, start and accept shapes, call config, live call list, and the `call.missed` notification data.
- New `call.updated` realtime event.
- `MessageSystemEvent` gains `CALL`, and every message payload carries `call`, which is null unless it is a `CALL` system message.
- New error codes: `CALLS_DISABLED`, `CALL_NOT_FOUND`, `CALL_IN_PROGRESS`, `CALL_BUSY`, `CALL_NOT_RINGING`, `CALL_NOT_JOINED`.
