---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

Group chats can now hold voice calls.

- Call from the header of a group. Everyone else in the group is rung for 30 seconds, and several people can answer.
- While a call is live, anyone in the group can join it from the header, including people who missed or declined the ring, left the call, or were added to the group during it. The group's row in the sidebar shows that a call is live.
- Declining, hanging up or closing the tab affects only that person. The call ends when the last person leaves it, when everyone declines, or when nobody answers.
- Leaving the group, or being removed from it, also removes you from its call.
- Camera and screen sharing work in group calls. Only one person shares at a time: starting a share while someone else is sharing asks you to confirm, and then stops their share. In 1:1 calls both people can still share at once.
- Each call leaves one entry in the group. Anyone who misses the ring gets a `call.missed` notification that names the group.
- New endpoint `POST /api/v1/calls/:id/join`. `GET /calls/live` and `call.updated` also reach group participants who are not in the call.
- `@abinest/contracts` adds `roomKind` and `updatedAt` to the call view, the join input, optional `roomKind` and `roomName` to the `call.missed` notification data, and the `CALL_ENDED` error code.
- There is no database migration and no new environment variable.
