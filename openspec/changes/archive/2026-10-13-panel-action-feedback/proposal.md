# Proposal

## Why

When a user finishes a write, they cannot see the result. Saving a project and editing a user stay on the page and succeed silently; create, delete, sign-in and sign-up only change the route. Errors open as a floating message instead of staying next to the form. The button already has a loading state while an action is running. What is missing is a short confirmation for success, and an error that stays in the page flow.

## What Changes

- Successful user-initiated API writes show a message in the active locale that names the action, using `useMessage().success`. No new feedback composable is added.
- The same writes, when they fail, show the translated error code in the flow of the form or list, where query errors are already shown. No message or notification is used for errors.
- While an action is running, the feedback is the loading state of the button that started it.
- The existing writes are brought to this rule: sign-in, sign-up, sign-out, project create, project update, project delete, user update.
- The panel rule writes the same principle down, so that future screens do not ship with a silent success or a floating error.
- Loading and errors of a page query stay on the page. Field validation stays on the field. Theme and locale changes produce no success message.
- The sign-out request stays best-effort as it is today: a server error is swallowed, and the success message is shown once the local session ends.

## Capabilities

### New Capabilities

- `panel-feedback`: loading state on the button, translated error in the page flow, and a `useMessage` success confirmation for user-initiated API writes.

### Modified Capabilities

- None. `admin-users` asks for a translated text on the last-admin error; it does not name the channel. The text in the page flow satisfies that requirement. `runtime-seed` does not define panel feedback.

## Impact

- `apps/panel`: sign-in, sign-up, sign-out, project create, project detail and user detail. `en` / `tr` success texts. The floating error call in `useErrorToast` is not used for write errors.
- `.cursor/rules/panel.mdc`: write feedback principle.
- The API, contracts and the existing inline loading/error layout of query lists do not change.
