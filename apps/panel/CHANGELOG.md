# @abinest/panel

## 0.2.0

### Minor Changes

- 59965a7: Admins can control who can sign up, who can create projects and how long join links work, under Settings > Access. Changes apply without a restart, and the defaults keep the previous behaviour. There is no database migration and no new environment variable.

  - A new `access` settings group, which `PATCH /api/v1/system/settings/access` accepts:
    - `registration`: `open` (default), `invitation`, where a new account needs an active join link, or `closed`.
    - `allowedEmailDomains`: the email domains that can sign up. `null` (default) allows every domain. Email addresses are not verified.
    - `projectCreation`: `everyone` (default) or `admins`.
    - `maxJoinLinkDuration`: `unlimited` (default), `30d`, `7d`, `1d` or `1h`.
  - With `invitation`, every project admin can create links that let new people sign up. With `closed`, existing users can still join projects through join links.
  - `POST /api/v1/auth/register` accepts an optional `joinToken`, which is checked only with `invitation`. Signing up does not add the user to the project.
  - The join link limit also applies to existing links. A link's effective expiry is the earlier of its own expiry and its creation time plus the limit. Join token responses return that date, and nothing stored changes, so relaxing the limit restores links that only the limit had expired.
  - `GET /api/v1/system/public` adds `access` with `registration`, `projectCreation` and `maxJoinLinkDuration`. The domain list is not included.
  - New error codes: `REGISTRATION_CLOSED`, `REGISTRATION_INVITE_REQUIRED`, `EMAIL_DOMAIN_NOT_ALLOWED`, `PROJECT_CREATION_RESTRICTED` and `JOIN_LINK_DURATION_NOT_ALLOWED`.
  - The panel hides sign-up, project creation and join link durations that the settings do not allow.

- 8858baa: **Breaking:** `JWT_ACCESS_SECRET` is now `APP_SECRET`, and it is the only server secret.

  - Rename the variable in your environment and download the new Compose or stack file. It must be at least 32 random characters, for example from `openssl rand -base64 48`. The old name is not read, and the API does not start without `APP_SECRET`.
  - The API derives a separate key from `APP_SECRET` for each use: CSRF cookies, search cursors, email codes and the encryption of the SMTP password and the plugin registry token. If you change `APP_SECRET`, enter those two secrets again.
  - Reload panel tabs that were open during the upgrade; saving fails until you do. Users stay signed in.
  - If you ran a build from `main`: `SETTINGS_ENCRYPTION_KEY` is no longer used, so enter a saved SMTP password and registry token again, and request a new code if one was pending. `secretsWritable` is removed from `GET /system/settings`, as is the `SETTINGS_SECRET_KEY_MISSING` error code. None of this is in 0.1.0.
  - The unused `@nestjs/jwt`, `@nestjs/passport`, `passport` and `passport-jwt` dependencies are removed from the API.

- 0804a48: You can now choose the microphone and speaker for a voice call.

  - The call screen has a device menu next to mute. A choice applies during the call, including while muted, and is remembered in this browser for the next one.
  - The speaker can be chosen in browsers that support it.
  - Unplugging the active microphone moves the call to another one. When none is left, the mute button shows you as muted instead of looking on while nobody can hear you.

- 0405263: You can now turn your camera on during a voice call.

  - The camera button is on the call screen once the call is answered. The camera is off when every call starts. Your browser asks for access the first time you turn it on, and the call continues with audio if it is denied or no camera is available.
  - Video takes the avatar's place on the call screen and shows the whole picture without cropping. Your own preview is mirrored. While a screen is shared, the small tiles show the video too.
  - Leaving the call screen keeps the camera on. The sidebar or call bar then shows a button that turns it off.
  - Turning the camera off or ending the call stops the camera.
  - The call token now allows camera video. A call that is already running during the upgrade cannot turn the camera on.
  - Camera video goes through your LiveKit server and uses far more bandwidth than voice: up to about 2.3 Mbit/s from each person with the camera on and 1.7 Mbit/s to the viewer. It uses the same media ports as call audio. There is no database migration and no new environment variable.
  - The microphone now also asks the browser for voice isolation, in browsers that support it.

- 73f12bf: Calls now remove background noise from your microphone.

  - The audio settings button is next to the microphone and speaker menu on the call screen. Changes apply during the call, without reconnecting or changing whether you are muted.
  - Noise suppression is on by default and replaces the browser's own noise suppression and voice isolation. Echo cancellation and automatic gain control stay on.
  - A noise gate can silence your microphone between words. It is off by default and works only while noise suppression is on.
  - Gate sensitivity is Auto by default. In Manual you set the threshold on a bar that shows your voice level.
  - Processing runs in your browser and the settings are saved there. In a browser that cannot run it, the call continues with the browser's own filters and the audio settings say so.
  - There is no database migration and no new environment variable.

- dcefdc6: You can now share your screen during a voice call.

  - Share and Stop are on the call screen once the call is answered. In a 1:1 call both people can share at the same time.
  - The other person sees the whole screen, with a full screen button where the browser supports it. The person sharing sees a status instead of a preview. Away from the call screen, the sidebar or call bar shows who is sharing.
  - A shared browser tab can include its sound, in browsers that support it. System audio is never included, and the panel's own tab is not offered where the browser can leave it out, so the other person's voice does not echo back. Mute affects only your microphone.
  - Browsers that cannot capture the screen, such as phone browsers, show no Share button and can still watch.
  - The call token now allows screen share video and audio besides the microphone.
  - A shared screen goes through your LiveKit server and uses far more bandwidth than voice: up to about 3 Mbit/s from the person sharing and 2.5 Mbit/s to the viewer. It uses the same media ports as call audio. There is no database migration and no new environment variable.

- 85f6c6b: Voice calls now have their own screen, and the rest of the panel stays usable while you are on a call.

  - Starting or answering a call opens the call screen. You can leave it at any time without interrupting the call.
  - The screen shows everyone on the call, who is speaking, whether the other person is muted, your connection quality, and when the call is reconnecting.
  - When a call ends, the screen shows what happened and how long the call lasted, with buttons to open the chat or close the screen.
  - In the sidebar and in the call bar, selecting the person on the call now returns to the call screen instead of opening the chat.

- 87b72a0: Mentions and notifications now live in the sidebar, next to the directory.

  - A rail at the left edge of the sidebar switches between Directory, Mentions and Notifications, with the app logo above it. The panel remembers the view you chose on that device.
  - Mentions and notifications no longer open in popovers. The bell is gone from the sidebar footer and the mention button from the top of the sidebar; their unread counts show on the rail.
  - Opening a mention keeps the list in place and highlights the open message, so you can work through several in a row.
  - The archive button moved into the header of the Directory view.

- d39b504: Project admins get an actions menu on each project row in the directory: Invite people, Add workspace, Edit, and Manage members.

  - Invite people creates a join link in a dialog (7 days by default) and copies it, without leaving the current page.
  - Add workspace opens a dialog instead of a popover. While edit mode is on, the project row shows a Done button.
  - The members screen creates join links through the same dialog, and its join URL column shows the full link instead of the bare token.

- e92eab0: **Breaking:** the change-password endpoint moved, and the Passwords settings tab is now Security. People can confirm their email with a code and reset a forgotten password with one. There is no new environment variable.

  - **Breaking:** `POST /api/v1/auth/change-password` is now `POST /api/v1/auth/password/change`. The old path is gone. The panel is updated; other API clients must switch.
  - **Breaking:** the Passwords tab under Settings is now **Security**. It also holds the session lifetime, which moved from General, and the new email verification switch. `?tab=passwords` no longer selects a tab.
  - **Email verification** is off by default. An admin turns on `security.emailVerificationRequired` under Settings > Security, and only while mail is enabled (`PATCH /api/v1/system/settings/security` answers `422` otherwise). It applies only while mail is on, without a restart.
    - With it on, a new person is signed in and emailed a 6-digit code. Until they enter it, every API request except `GET /api/v1/auth/me`, `POST /api/v1/verification/email/confirm` and `POST /api/v1/verification/email/resend` answers `403` with `EMAIL_NOT_VERIFIED`, real-time connections are refused, and the panel shows only a verification screen. This comes before the expired password check.
    - With it off, a new person is created as verified.
    - Turning it off, or turning mail off, lifts the restriction. People who never verified stay unverified.
  - **Codes** are 6 digits, valid for 15 minutes, work once and stop working after 5 attempts. A new code replaces the old one and can be asked for once every 60 seconds. Only a keyed hash is stored. The emails are in English.
    - A person gets at most 10 attempts in 24 hours across all codes, counted separately for verification and for password reset; a new code does not give attempts back. After that, `POST /api/v1/verification/email/confirm` and `POST /api/v1/auth/password/reset/confirm` answer `429` with `RATE_LIMITED` and a `Retry-After` header, even for the correct code. Reset attempts are counted per address, so an address without an account is refused the same way.
  - **Password reset:** the sign-in page offers Forgot password while mail is on. `POST /api/v1/auth/password/reset/request` answers `204` for every address, and `POST /api/v1/auth/password/reset/confirm` sets the new password. The password policy applies. A reset signs out every session of the person, ends an expired password, records the password in the history and marks the email as verified.
  - **Admins** can mark a user as verified with `POST /api/v1/users/:id/verify-email`, from the user screen. There is no way to mark a user as unverified. `PATCH /api/v1/users/:id` now rejects unknown fields instead of ignoring them.
  - `GET /api/v1/system/public` adds `passwordResetEnabled`. The signed-in user, in `GET /api/v1/auth/me` and in the sign-in and sign-up responses, has `emailVerificationPending`.
  - New error codes: `EMAIL_NOT_VERIFIED`, `EMAIL_CODE_INVALID` and `EMAIL_VERIFICATION_NOT_REQUIRED`.
  - `@abinest/contracts` adds `confirmEmailVerificationSchema`, `requestPasswordResetSchema`, `confirmPasswordResetSchema`, `emailCodeSchema` and `EMAIL_CODE_LENGTH`.
  - Database migration: adds the `email_codes` table and **marks every existing user as verified**, so nobody is asked for a code after the upgrade. It runs automatically on start.

- 558da71: The sign-in, registration and project invitation screens have a new look. A side panel holds the app logo and name, the form and a theme toggle. On wide screens the abinest logo fills the area beside it, and on narrow screens the panel takes the whole window.

  - The screens show the abinest logo instead of the first letter of the app name. The logo does not change when an instance renames the app. The invitation screen shows it in place of the project's first letter.
  - The language switcher is gone from these screens. You can still change the language under Preferences once you are signed in. The language shown before sign-in is English unless the browser has stored a choice.
  - Fields are checked when you leave them, and an empty field stays quiet until the first submit. Submitting twice in a row sends one request. Server errors appear above the button.
  - The registration form says that a password needs at least 8 characters, and the password messages are more specific.
  - The invitation screen shows a loading placeholder while it checks the link.

- 0cb50b8: **Breaking:** admins set the file upload limits in the panel, and by default every file type can be uploaded.

  - Before, only JPEG, PNG, GIF, WebP, PDF, plain text, `.docx` and `.xlsx` files were accepted. After the upgrade every type is accepted, including programs. To restrict them, list the allowed extensions under Settings > Files.
  - Settings > Files has three limits that apply without a restart: the maximum file size (default 10 MB, up to 2047 MB), the allowed file extensions (default: every type) and the number of files per message (default: no limit). The list is matched against file names and does not inspect content. Lowering a limit never removes or hides existing files.
  - The API holds each upload in memory. Before you raise the size limit, give the API enough memory, and let your reverse proxy accept requests a little larger than the limit. An upload that takes longer than 5 minutes to arrive fails. The Swarm stack limits the API to 512 MB.
  - An attachment's type now comes from its file extension, not from what the client declares. Every file response sends `nosniff`. Only JPEG, PNG, GIF and WebP are shown in the browser; everything else, now including other image types and PDF, is downloaded, and HTML and JavaScript are sent as plain text. Before you roll back, note that the previous version shows any file with an image type, SVG included, in the browser.
  - The public settings, `GET /api/v1/system/public`, now include `uploadLimits` and can be read without signing in. The admin settings have a new `files` group.
  - Fix: an upload that is too large is answered with `422` as documented, not `413`. The new error codes are `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` and `TOO_MANY_ATTACHMENTS`. A rejected avatar upload uses the first two.
  - The panel checks files against the limits when they are added and again before sending, and says which limit was broken.
  - The settings page is rewritten in plain language. It no longer shows environment variable names; the documentation lists them.
  - `@abinest/contracts` adds `uploadLimitsSchema`, `UploadLimits`, `UPLOAD_PRESETS`, `INLINE_MIME_TYPES`, `fileExtensionOf` and related constants, and adds `uploadLimits` to the public settings schema. It removes `FILE_ALLOWED_MIME_TYPES`, `fileAllowedMimeTypeSchema`, `FileAllowedMimeType` and `FILE_MAX_BYTE_SIZE`.
  - No database migration.

- d6925bc: Group chats can now hold voice calls.

  - Call from the header of a group. Everyone else in the group is rung for 30 seconds, and several people can answer.
  - While a call is live, anyone in the group can join it from the header, including people who missed or declined the ring, left the call, or were added to the group during it. The group's row in the sidebar shows that a call is live.
  - Declining, hanging up or closing the tab affects only that person. The call ends when the last person leaves it, when everyone declines, or when nobody answers.
  - Leaving the group, or being removed from it, also removes you from its call.
  - Camera and screen sharing work in group calls. Only one person shares at a time: starting a share while someone else is sharing asks you to confirm, and then stops their share. In 1:1 calls both people can still share at once.
  - Each call leaves one entry in the group. Anyone who misses the ring gets a `call.missed` notification that names the group.
  - New endpoint `POST /api/v1/calls/:id/join`. `GET /calls/live` and `call.updated` also reach group participants who are not in the call.
  - `@abinest/contracts` adds `roomKind` and `updatedAt` to the call view, the join input, optional `roomKind` and `roomName` to the `call.missed` notification data, and the `CALL_ENDED` error code.
  - There is no database migration and no new environment variable.

- 66938e1: **Breaking:** group chats, with changes to the room API.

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

- 274015c: The sign-in, registration and invitation screens and rooms show a faint honeycomb pattern, taken from the hexagon in the abinest logo. On the sign-in screens it fades out around the logo. In rooms it sits behind the messages, while the room header and the message composer keep a plain background. The pattern follows the light and dark theme.
- 761ecc8: Admins can turn voice calls off and change the API log level in the panel, and the panel shows the configured application name. Upgrading without changing a setting keeps calls and logging as before. There is no database migration and no new environment variable.

  - The application name from Settings > General now appears on the sign-in, registration and join pages, at the top of the sidebar and as the browser tab title, not only in email. Anyone who can reach the instance can read it.
  - New voice calls setting, on by default. Calls need both the `LIVEKIT_*` variables and this setting. Turning it off blocks new calls only: a call that is ringing or in progress can be answered, declined, reconnected and hung up. Without LiveKit the switch is disabled.
  - New log level setting, empty by default. A selected level replaces `LOG_LEVEL` without a restart, and clearing it restores `LOG_LEVEL`. `silent` can only be set through `LOG_LEVEL`.
  - New endpoint `GET /api/v1/system/public`, readable without a session, returns `{ appName, callsEnabled }`.
  - `GET /api/v1/system/settings` adds the `calls` and `diagnostics` groups, which `PATCH /api/v1/system/settings/:group` accepts, and `runtime.callsConfigured`.
  - `@abinest/contracts` adds `publicSettingsSchema`, `settingLogLevelSchema` and the two settings groups.

- a7d659a: Notifications and mentions now show up right away.

  - A new notification or mention reaches the Notifications and Mentions badges and views as soon as it is stored, in every open tab and device.
  - Marking a notification read in one tab or device marks it read in the others.
  - After the connection drops and comes back, the panel catches up on what it missed.
  - The panel no longer refreshes notifications every 60 seconds.
  - `@abinest/contracts` adds the `notification.created` and `notification.read` realtime events.
  - There is no database migration and no new environment variable.

- dd8a040: An admin can remove a plugin whose folder is gone from the plugins page, instead of deleting its row in the database.

  - A `plugin_installs` row outlives its folder, for example when `PLUGINS_DIR` points at a local checkout and is later switched back. Such a plugin was shown as Local, with no way to remove it.
  - `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `install.present`: `true` when `PLUGINS_DIR` has an entry for the plugin, `false` when it has none. A symbolic link counts as present.
  - `DELETE /api/v1/plugins/:pluginId` now works on a plugin whose folder is gone, whatever its `source`, with or without `purgeData`. The bot user, its messages and its files are kept, as with any uninstall. A plugin whose folder exists keeps the earlier rule, and update still answers `409` with `PLUGIN_NOT_MANAGED` for a plugin that is not from the registry.
  - The plugins page shows such a plugin as Missing, in the group that needs attention, with Uninstall and, when the registry has a compatible release, Install. A registry plugin whose folder was deleted is Missing too, not Failed to start.
  - No database migration.

- 4bd3646: Starting a chat from the Direct section now opens a New chat dialog.

  - People from your direct and group chats are suggested before you type.
  - You can move through people and open a chat from the keyboard.
  - Tick people to create a group in the same dialog.

- 7e25cbc: The call screen now stays usable in large calls.

  - Tiles are landscape (16:9) and the name sits over the lower edge, so camera video fills the tile instead of a narrow strip. The call screen has the same faint pattern behind it as rooms.
  - A page holds up to 4 by 4 tiles, fewer on a small screen, with previous and next controls below. You come first, then people with their camera on. Someone who speaks from a later page is brought to the first.
  - When a large group is still ringing, the people ringing are shown as a count instead of a tile each.
  - While a screen is shared, the participants are one row below it, with the same controls.
  - Only the cameras on screen are downloaded: none from other pages, and none while you are away from the call screen. What each person uploads is unchanged.

- 2aaad1f: Panel plugins can read who is signed in.

  - `usePluginContext()` and the argument of a composer action's `onActivate` add `me()`, which returns `{ id, email, name, avatarUpdatedAt, role }`, or `null` once the session has ended. It is reactive inside a computed, watcher or template, and the context passed to `setup` does not have it.
  - `avatarUrl(user, size)` returns the avatar URL, at size `thumb` or `sm`, of the signed-in user or any user with an `id` and `avatarUpdatedAt`, or `null` when they have no avatar.
  - `@abinest/plugin-sdk-panel` exports the `PanelUser` and `PanelAvatarSize` types.
  - `role` only decides what to show. Plugin routes still authorize with `auth.user`.

- a4661b8: **Breaking:** admins set a password policy under Settings > Security, and passwords expire after 90 days by default.

  - **Every existing user must change their password on the same day.** Counting starts at the upgrade, so 90 days after it, each user who has not changed their password is limited to changing it. To avoid this, set the expiry to Never in Settings > Security before that day, or right after the upgrade.
  - The password fields of the `security` settings group apply without a restart:
    - `passwordMinLength` (8 to 128, default 8) and `passwordRequireUppercase`, `passwordRequireLowercase`, `passwordRequireDigit`, `passwordRequireSymbol` (default off).
    - `passwordHistoryCount` (0 to 24, default 5): a new password cannot match any of the user's last N passwords. 0 turns the check off.
    - `passwordExpiryDays` (1 to 3650, default 90), or `null` for passwords that never expire.
  - The rules apply to sign-up and password changes, and only to passwords chosen from now on. Stricter rules never force a change. The first admin from `ADMIN_PASSWORD` keeps the fixed 8 to 128 limit.
  - Every password a user chooses is remembered, also while the history check is off. Passwords set before this version are not compared until their owner changes them.
  - A user whose password expired can still sign in, but every API request except `GET /api/v1/auth/me`, `GET /api/v1/auth/csrf`, `POST /api/v1/auth/logout` and `POST /api/v1/auth/password/change` answers `403` with `AUTH_PASSWORD_EXPIRED`. Real-time connections are refused, and open ones end within a minute. The panel sends the user to a screen that asks for a new password, and warns during the last 7 days. Changing the password still needs the current one and signs out the other sessions.
  - Expiry is computed from the last change, so lowering `passwordExpiryDays` expires some passwords at once, and `null` lifts the limit for everyone.
  - `POST /api/v1/auth/register` and `POST /api/v1/auth/password/change` answer `422` with `PASSWORD_POLICY_VIOLATION` when a rule is broken. `errors` lists one entry per failed rule: `minLength`, `uppercase`, `lowercase`, `digit`, `symbol` or `history`.
  - `GET /api/v1/system/public` adds `passwordPolicy` with the five complexity fields. History and expiry are not included. The user in `GET /api/v1/auth/me` and in the sign-in and sign-up responses has `passwordExpiresAt`, for the signed-in user only.
  - `@abinest/contracts` adds `evaluatePasswordPolicy`, `passwordComplexitySchema`, `passwordViolationSchema`, `PASSWORD_HISTORY_MAX` and the related types, and adds `passwordExpiresAt` to the public user.
  - Database migration: adds `users.passwordChangedAt`, set to the migration time for every existing user, and the `password_histories` table. It runs automatically on start.

- 2efd3fc: Plugins have a name, a description and a category, and the plugins page shows them.

  - `plugin.json` accepts optional `name` (up to 80 characters), `description` (up to 200) and `category`.
  - `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `listing` with those three fields. They come from the newest stable registry release or from the installed `plugin.json`.
  - The plugins page shows the name, description and category with a letter avatar, filters by category, and searches names and descriptions as well as ids.
  - **Breaking:** `abinest pack` requires `name`, `description`, a category from the list below, `icon.png` (PNG, up to 256 KiB), one to eight PNG or WebP screenshots of up to 2 MiB each under `screenshots/`, and an `engines.core` range that excludes hosts older than `0.2.0`. `abinest build` and `abinest watch` require none of these.
  - Categories: `communication`, `meetings`, `project-management`, `time-tracking`, `productivity`, `knowledge`, `developer-tools`, `devops`, `hr`, `finance`, `customer-support`, `culture`, `other`.
  - A `0.1.0` host treats a release that declares the new fields as incompatible.
  - No database migration.

- 65677af: The plugins page shows plugin icons, and each plugin has a detail page with screenshots, a changelog and its version history.

  - The registry index may give each plugin a `listing` with the `version` it belongs to, an `icon`, up to eight `screenshots` and a `changelog`, all as paths under `listing/<pluginId>/` in the registry repository. A malformed `listing` is ignored; the plugin stays installable.
  - `GET /api/v1/plugins`, and the install, update, enable and disable responses, add `iconUrl`, `screenshotUrls` and `changelogUrl` to `listing`. They are `null` or empty when the registry has no file.
  - New admin-only routes `GET /api/v1/plugins/:pluginId/listing/icon`, `.../listing/screenshots/:position` and `.../listing/changelog` serve the files from the registry repository, so the registry can stay private. The API checks the image type and size first.
  - The plugins page shows the icon, with the name's first letter as a fallback, and links each plugin to `/plugins/:pluginId`. The detail page shows the header with the same actions as the list, screenshots, the changelog, every release with its publish date, and a link to the repository.
  - The changelog is Markdown. Raw HTML and images are shown as text, and only `http`, `https` and `mailto` links work.
  - No database migration.

- 610425f: Plugins send live events through channels, each with its own rule for who may subscribe.

  - A plugin declares a channel during `start` with `app.realtime.registerChannel({ name, scope?, roomKinds?, authorize? })`. With `scope: "room"` only users who can see the room may subscribe, and `authorize` may narrow that further. A channel without a scope requires `authorize`.
  - `app.realtime.publish({ channel, roomId?, key?, event, data })` reaches the current subscribers of one channel instance. `data` is a JSON object of at most 65536 bytes. The host neither stores nor replays it.
  - `app.realtime.kick({ channel, roomId?, key?, userId })` and `app.realtime.close({ channel, roomId?, key? })` end subscriptions. The host also ends them when a user is removed from the room and when the plugin stops.
  - Panel code opens a channel with `usePluginContext().realtime.channel(name, { roomId?, key? })`. The handle has `status`, `on`, `onReconnect` and `release`; handles with the same name and target share one subscription.
  - To send to a single user, pass the user id as `key` and register `authorize: ({ user, key }) => key === user.userId`.
  - `@abinest/contracts` adds the `plugin.channel.event` and `plugin.channel.ended` realtime events and the channel subscribe, unsubscribe and acknowledgement schemas.
  - No database migration.

  **Breaking:** `app.embeds.publish(kind, ref, data)`, the `data` prop of embed renderers and the `plugin.embed.updated` event (with `PluginEmbedUpdatedEvent`, `embedDataSchema`, `EmbedData` and `EMBED_DATA_MAX_BYTES`) are removed. To keep cards live, publish to a room-scoped channel and open it from the card. Publishing now needs the `roomId` of the card, which the plugin receives when it calls `embeds.create`.

  ```ts
  // server, in start
  app.realtime.registerChannel({ name: "cards", scope: "room", roomKinds: ["CHAT", "GROUP"] });
  // instead of app.embeds.publish("poll", ref, data)
  await app.realtime.publish({
    channel: "cards",
    roomId,
    event: "poll.updated",
    data: { ref, ...data },
  });

  // card component, in setup
  const cards = usePluginContext().realtime.channel("cards", { roomId: props.roomId });
  cards.on("poll.updated", (data) => {
    if (data.ref === props.embedRef) apply(data);
  });
  // Events are not replayed, so load the state again after every acknowledgement. Load it once up
  // front too: a refused subscription, such as a former group member's, is never acknowledged.
  cards.onReconnect(() => refetch());
  void refetch();
  ```

- 6c83136: Plugin rooms can be linked to with a URL query, such as `/rooms/<roomId>?issue=42`.

  - A room renderer receives a new `query` prop: the room's URL query as a read-only record of strings. It changes in place, without starting the component again.
  - The panel keeps keys that match `^[a-z][a-z0-9-]{0,31}$` with a value of at most 256 characters, takes the first value of a repeated key, drops a key without a value and keeps at most 8 keys.
  - `usePluginContext()` and the argument of a composer action's `onActivate` add `navigation.openRoom(roomId, { query?, replace? })`. It opens any room. The query replaces the room's whole query, and invalid input throws without navigating.
  - `@abinest/plugin-sdk-panel` exports the `PanelRoomQuery`, `PanelRoomOpenOptions` and `PanelPluginNavigation` types.
  - Whoever shares a link chooses the query values. Plugin routes must authorize what a value names.

- 352414c: Plugins can add their own kind of room to workspaces.

  - **Breaking:** `PanelRoomKind` in `@abinest/plugin-sdk-panel` gains `PLUGIN`. A plugin that handles every kind must handle it.
  - A plugin declares a room type with `app.rooms.registerType` and draws it with `ctx.rooms.registerRenderer`. Project admins create these rooms while the plugin is running.
  - Plugin rooms have no messages or calls. They are hidden while the plugin is disabled or uninstalled, and come back when it is installed and enabled again.
  - New `GET /api/v1/plugins/room-types`, and a new `PLUGIN_ROOM_TYPE_UNAVAILABLE` error code.
  - Room, directory and search room items carry `plugin`.
  - Plugin routes receive `req.room.plugin`. A `room` route without `roomKinds` also receives plugin rooms.
  - Upgrading runs one database migration. It adds a room kind and two columns, and changes no existing rows.

- d69690f: The Preferences page now has the same layout as system settings, with an Appearance tab and a Notifications tab.

  - Changes are no longer saved as soon as you make them. Each tab has its own Save button, and a new theme or language applies after you save.
  - Listen plays the selected message or mention sound, even before you save it.

- fcdb906: **Breaking:** the `auth` and `passwordPolicy` settings groups are now one `security` group. This affects builds from `main`; neither group is in 0.1.0.

  - **Values stored under `auth` and `passwordPolicy` are not carried over.** Session lifetime, email verification and the password policy start from their defaults (email verification off, passwords expire after 90 days). Set them again under Settings > Security.
  - `PATCH /api/v1/system/settings/security` replaces `PATCH /api/v1/system/settings/auth` and `PATCH /api/v1/system/settings/passwordPolicy`, and `GET /api/v1/system/settings` returns `security`.
  - `sessionTtlDays`, `sessionIdleHours` and `emailVerificationRequired` keep their names. The password policy fields get a `password` prefix, for example `passwordMinLength` and `passwordExpiryDays`.
  - The `passwordPolicy` object in `GET /api/v1/system/public` does not change.
  - `@abinest/contracts` adds `securityPasswordComplexity`.
  - The panel tab Authentication is now Security (`?tab=security`).

- c69f555: The API now serves the panel, so abinest runs as one image and one service. nginx and the separate panel image are gone.

  - **Breaking:** one image, `ghcr.io/abinest/abinest`, replaces `ghcr.io/abinest/abinest/api` and `ghcr.io/abinest/abinest/panel`. `ABINEST_IMAGE` replaces `API_IMAGE` and `PANEL_IMAGE`.
  - **Breaking:** the application is reached on port `3000` instead of `8080`. Compose publishes `3000:3000`, and the Swarm stack no longer publishes `8080`.
  - **Breaking:** the Compose and Swarm files have no `panel` service. `PANEL_PORT`, `PANEL_API_BASE_URL`, `PANEL_API_PROXY_TARGET`, `API_BASE_URL`, `API_PROXY_TARGET` and `APP_ENV` are no longer used.
  - **Breaking:** the panel cannot be hosted apart from the API. It always calls the address that served it, and the `env.js` runtime configuration is removed.
  - With voice calls on, the API proxies LiveKit signaling under `/livekit/` to `LIVEKIT_URL`. It forwards only the signaling paths under `/livekit/rtc`, and passes no cookies in either direction. Call audio still goes straight to LiveKit.
  - Updating or restarting the application can now interrupt calls in progress, because their signaling goes through the API.
  - A panel tab left open across an upgrade now loads the new version when it can no longer load a part of the old one.
  - The panel's files are served precompressed with Brotli and gzip.

  To upgrade an existing installation:

  1. Take the new Compose or Swarm file and its env example. Set `ABINEST_IMAGE`, and remove the variables listed above.
  2. Point your reverse proxy or domain at port `3000` of the `api` service. It must forward WebSocket upgrades. Without a reverse proxy, users open port `3000`. Change `CORS_ORIGINS` if it names the old address.
  3. Redeploy and remove the old `panel` service: `docker compose up -d --remove-orphans` with your usual `--env-file` and `-f` options, or `docker stack deploy --prune`.

- 9511da9: System settings now save from one bar at the bottom of the page instead of a Save button on each card.

  - The bar lists every unsaved change, and can save or discard all of them at once.
  - Leaving a tab or the page with unsaved changes asks whether to discard them.

- 88ce914: Failed sign-ins, registrations and password changes are limited. The limits are on after the upgrade, with their defaults.

  - Admins change them under Settings > Security > Sign-in protection. They are fields of the `security` settings group and apply without a restart:
    - `maxFailedLogins` (3 to 10, default 5): failed sign-ins for one account from one IP address before a block.
    - `lockoutMinutes` (5 to 30, default 15): how long that block and the password change block last.
    - `maxFailedLoginsPerIp` (20 to 1000, default 50): failed sign-ins per IP address per hour.
    - `maxRegistrationsPerIp` (1 to 1000, default 5): new accounts per IP address per hour.
    - `maxFailedPasswordChanges` (3 to 10, default 5): wrong current passwords before a block.
  - Two limits are fixed at 100 per hour: failed sign-ins for one account from all addresses together, and failed password changes by one user.
  - `POST /api/v1/auth/login`, `POST /api/v1/auth/register` and `POST /api/v1/auth/password/change` answer `429` with `RATE_LIMITED` and a `Retry-After` header in seconds. A blocked sign-in is refused even with the correct password.
  - At most two passwords are hashed at once and twenty more wait for up to five seconds. A request beyond that also gets `429`.
  - The IP limits count the address that one trusted proxy reports. Without a reverse proxy a client can forge it, and behind two proxies or Swarm's ingress network many people share one address.
  - The counters are kept in Redis when `REDIS_URL` is set, and in the API's memory otherwise.

- 48427be: The account menu at the bottom of the sidebar has a new, shorter design.

  - You can change your status inside the menu, without a second popup.
  - A light and dark switch next to Sign out saves your theme to your account right away.
  - The menu button now shows your current status under your name.

- 7ea45ab: 1:1 voice calls in private rooms, with LiveKit as a self-hosted media server. Calls are off by default.

  - Call from the header of a private room. There is no recording.
  - Every tab and device of the person called rings, and the first to answer takes the call. The caller sees "Calling…" until the call is answered or declined, or for 30 seconds, whatever the other person's availability. Do not disturb rings without sound, and room mute has no effect.
  - The incoming call appears as a card that does not block the page. During a call the panel shows it above the account menu, or in a call bar on narrow screens, with mute and hang up. A second caller can be declined, or answered by ending the current call.
  - Reloading or closing the tab that holds a call ends it, after the browser asks for confirmation where it supports that.
  - Each call leaves an entry in the room. It counts as unread and reveals a hidden room. A missed or cancelled call also creates a `call.missed` notification for the person called.
  - New optional env: `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. Set all three or none; the API does not start with only some of them.
  - Calls need the panel on HTTPS (or `http://localhost`), and TCP `7881` and UDP `7882` open to users, because call audio goes straight to LiveKit. TURN is not enabled, so networks that allow only port `443` cannot connect audio.
  - Docker Compose has a new `livekit` service in the `calls` profile, with its `livekit.yaml`. Update your Compose file, so that the `LIVEKIT_*` variables reach the API. The API proxies LiveKit signaling under `/livekit/`, so browsers need no separate address for LiveKit.
  - **Docker Swarm:** the new `stack.yml` always contains a `livekit` service and reads `livekit.yaml` from the same directory. If you do not use calls, delete the `livekit` service and the `configs` block before you deploy.
  - **Docker Swarm:** deploy with `set -a; . ./.env; set +a` and then `docker stack deploy -c stack.yml abinest`. The earlier `docker compose config` pipeline fails on recent Docker versions.
  - The database migration adds the `calls` and `call_participants` tables, `messages.callId` and the `CALL` system event. Existing data is not changed.
  - New endpoints under `/api/v1`: `GET /calls/live`, `POST /rooms/:roomId/calls`, `POST /calls/:id/accept`, `POST /calls/:id/decline`, `POST /calls/:id/hangup`, and `POST /calls/livekit/webhook` for LiveKit, which verifies its signature.
  - `@abinest/contracts` adds the call schemas, the `call.updated` realtime event, the `call.missed` notification data and the `CALLS_DISABLED`, `CALL_NOT_FOUND`, `CALL_IN_PROGRESS`, `CALL_BUSY`, `CALL_NOT_RINGING` and `CALL_NOT_JOINED` error codes. `MessageSystemEvent` gains `CALL`, and every message payload carries `call`, which is null unless it is a `CALL` system message.

### Patch Changes

- 60388ef: In the dark theme, mobile browsers such as Safari on iPhone no longer show gray bands above and below the app, and status dots now use their dark theme colors. The page background, scrollbars and built-in browser controls follow the selected theme. Some text may look slightly different, because the whole page now uses the theme's font settings.
- 761b56c: On iPhone and iPad, selecting a text field or the message editor no longer zooms the page. Pinch zoom may be blocked in some browsers and in-app browsers other than Safari.
- 6ea9dfa: The panel's favicon is now the abinest logo. It also ships a `favicon.ico`, an `apple-touch-icon.png` and a `theme-color`. The API now serves `.ico` files with the `image/x-icon` content type.
- 0a05254: Colors across the app now follow the light and dark themes.

  - In the dark theme, surfaces, borders, badges and the `@` and `/` suggestion lists no longer use light colors.
  - Dividers that were missing in the room header, member list, call screen and call banner now show, and the "edited" and reply labels are muted.
  - The sidebar no longer has its faint tint. The sidebar and account menu use the theme's text, line and hover colors.
  - The message field, code blocks and attachments use the theme's borders and fills. In the light theme, mentions in the message field are fainter.
  - In the light theme, the unread count badge is slightly darker. The offline status dot is a different gray.

- Updated dependencies [59965a7]
- Updated dependencies [da02162]
- Updated dependencies [8858baa]
- Updated dependencies [e92eab0]
- Updated dependencies [0cb50b8]
- Updated dependencies [a4898a1]
- Updated dependencies [d6925bc]
- Updated dependencies [66938e1]
- Updated dependencies [761ecc8]
- Updated dependencies [a7d659a]
- Updated dependencies [dd8a040]
- Updated dependencies [2aaad1f]
- Updated dependencies [a4661b8]
- Updated dependencies [c892d9c]
- Updated dependencies [2efd3fc]
- Updated dependencies [65677af]
- Updated dependencies [610425f]
- Updated dependencies [6c83136]
- Updated dependencies [352414c]
- Updated dependencies [fcdb906]
- Updated dependencies [c69f555]
- Updated dependencies [88ce914]
- Updated dependencies [da02162]
- Updated dependencies [7ea45ab]
  - @abinest/contracts@0.2.0
  - @abinest/plugin-sdk-panel@0.2.0

## 0.1.0

- Initial release.
