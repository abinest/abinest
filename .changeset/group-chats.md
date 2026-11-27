---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

**Breaking:** group chats, with changes to the room API.

- Create a group from the Direct section. The name is optional.
- Groups have no owner. Any participant can add, remove, rename, and leave.
- Leaving or being removed keeps the group as read-only history, which can be archived. Groups are never deleted by leaving.
- Groups show system messages. They count as unread and create no notification.
- `GET /directory` returns `directRooms` instead of `privateRooms` and `groupRooms`, and omits hidden rooms. `includeHidden=true` adds hidden groups.
- `GET /rooms/private?search=` is replaced by `GET /people?search=`. New `PATCH /rooms/:id` renames a group.
- Room roster items have no `role`. `ROOM_LAST_OWNER` and `ROOM_INSUFFICIENT_ROLE` are removed; `ROOM_PARTICIPANT_NOT_FOUND`, `ROOM_LEFT`, and `ROOM_NOT_LEFT` are added.
- Messages carry `kind`, `systemEvent`, and `subject`.
- Plugins: former group members can call `GET` embed routes for cards in their history; other methods get `ROOM_LEFT`.
- Upgrading runs two database migrations. The first drops `room_participants.role`, so back up the database first.
