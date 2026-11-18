# Design

## Context

`NMessageProvider` wraps `RouterView` in `App.vue`. Write errors open through `useErrorToast.show` and `message.error`. List and detail reads print the error on the page with `NText`; the text comes from `messageFor` as `errors.<code>`. Submit buttons carry `:loading`. Successful writes print no message. `auth.store` swallows sign-out errors, and `useMessage` cannot be called there: it is a store outside the provider. See proposal.md and `specs/panel-feedback/spec.md`.

## Goals / Non-Goals

**Goals:**

- The success confirmation is `useMessage().success`, which stays visible even when the route changes.
- A write error is an `NText` in the same page flow as a read error.
- No new composable is added. The panel rule states the same split.

**Non-Goals:**

- `NNotification`, a loading bar, or putting the success text inside the form.
- New feedback for reads, field validation, theme and locale.
- Surfacing the error from the sign-out request.

## Decisions

### Two channels

A write in progress is the `:loading` state of the control that started it. Sign-in and sign-up use the existing `submitting` ref. On sign-out, the account button is `:loading` until `logout` finishes.

An error is an `NText type="error"` inside the form or list that started the write. The text comes from `messageFor(error)`. The raw server text is not written. On the project page, update and delete keep separate refs; each sits next to its own control. The relevant ref is cleared when a new attempt starts and on success.

A success calls `useMessage().success(t(key))` in the view or in the `UserMenu` setup. The key names the action: `auth.signedIn`, `auth.signedUp`, `auth.signedOut`, `projects.created`, `projects.saved`, `projects.deleted`, `users.saved`. They are added in both `en` and `tr`. The duration is the Naive default. The call can run before or after navigation; because the provider sits outside `RouterView`, the message stays.

Alternative: make the success an `NText`. The text disappears when the source page closes. Alternative: `message.loading`. The button already shows the busy state. Alternative: a `useFeedback` wrapper. `useMessage` directly is enough.

### `useErrorToast`

`show` is removed. `messageFor` stays and takes the name `useErrorMessage`. List and detail reads use the same helper. No floating error API remains.

The store does not print success or error. The sign-out success is in `UserMenu`, after `logout()` returns. `logout` still swallows the error.

### Panel rule

A principle is added to the UI section of `.cursor/rules/panel.mdc`: while a write is running, the control is busy; errors are `NText` and `errors.<code>` in the page flow; success is `useMessage().success` with an i18n key that names the action. Reads, field validation, theme and locale do not produce this message. No new composable.

## Risks / Trade-offs

- [After sign-in, the success message also appears on the target screen] → The spec requires this. Because the provider is outside, the message goes with the route.
- [Two writes on the project page can show errors at the same time] → Separate refs and separate `NText`. When one succeeds, only its own error is cleared.
- [`useMessage` throws Naive's error when called outside the provider] → Only the setup under `App.vue` calls it. It is not moved into the store.

## Migration Plan

The panel release is enough. The API and contracts do not change. Rollback means reverting the panel diff for this change.
