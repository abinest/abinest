---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

Notifications and mentions now show up right away.

- A new notification or mention reaches the Notifications and Mentions badges and views as soon as it is stored, in every open tab and device.
- Marking a notification read in one tab or device marks it read in the others.
- After the connection drops and comes back, the panel catches up on what it missed.
- The panel no longer refreshes notifications every 60 seconds.
- `@abinest/contracts` adds the `notification.created` and `notification.read` realtime events.
- There is no database migration and no new environment variable.
