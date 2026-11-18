# Tasks

## 1. Shared text and rule

- [x] 1.1 Rename `useErrorToast` to `useErrorMessage`. Remove `show`, `useMessage` and `h`; keep `messageFor`. Existing callers other than `LoginView`, `RegisterView` and `UserMenu` (`ProjectsListView`, `ProjectDetailView`, `ProjectCreateView`, `UsersListView`, `UserDetailView`) import the new name. Verify that neither `useErrorToast` nor `message.error` remains in `apps/panel/src`.
- [x] 1.2 Add the keys `auth.signedIn`, `auth.signedUp`, `auth.signedOut`, `projects.created`, `projects.saved`, `projects.deleted` and `users.saved` to `en.ts` and `tr.ts`. Verify that all seven keys exist in both files.
- [x] 1.3 Add the write-feedback principle to the UI section of `.cursor/rules/panel.mdc`: the control shows a busy state; errors stay in the page flow as `NText` with `errors.<code>`; success uses `useMessage().success` with an i18n key that names the action. Reads, field validation, theme and locale must not produce a success message. No new composable. Verify that all three are present in the file.

## 2. Session writes

- [x] 2.1 `LoginView` shows the submit error in the form flow with `NText type="error"`, the text comes from `messageFor`, and it is cleared on a new attempt and on success. On success call `useMessage().success(t("auth.signedIn"))`. The button stays `:loading`. Verify that no floating error remains in the template and that the success call is present.
- [x] 2.2 `RegisterView` uses the same error layout and shows `auth.signedUp` on success. The button stays `:loading`. Verify that no floating error remains in the template and that the success call is present.
- [x] 2.3 `UserMenu` sets the account button to `:loading` while sign-out is in progress. After `logout()` returns, it shows the `auth.signedOut` success message. `auth.store` keeps swallowing the sign-out error and does not call `useMessage`. Verify the busy button, the success call, and the `catch` in the store.

## 3. Project and user writes

- [x] 3.1 `ProjectCreateView` shows the error with `NText` in the form flow, and clears it on a new attempt and on success. On success, show `projects.created` before navigating to the detail route. The button stays `:loading`. Verify the error text and the success call.
- [x] 3.2 `ProjectDetailView` keeps a separate error ref for update and for delete. Each error is an `NText` next to its own control. On success, clear the relevant ref and show `projects.saved` or `projects.deleted`. Keep navigation to the new slug after a name change and the return to the list after delete. Verify the two refs and the two success keys.
- [x] 3.3 `UserDetailView` shows the update error with `NText` in the form flow, and clears it on a new attempt and on success. On success show `users.saved`. The button stays `:loading`. The existing `NText` layout for read errors stays. Verify the write-error text and the success call.

## 4. Verification

- [ ] 4.1 Verify that `pnpm --filter @abinest/panel typecheck` passes. In the browser, verify that the button is busy during sign-in, project save, project create, project delete and user save, that the error stays on the page, and that success appears as a short confirmation.
