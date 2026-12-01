---
"@abinest/panel": minor
---

The sign-in, registration and project invitation screens have a new look. A side panel holds the app logo and name, the form and a theme toggle. On wide screens the abinest logo fills the area beside it, and on narrow screens the panel takes the whole window.

- The screens show the abinest logo instead of the first letter of the app name. The logo does not change when an instance renames the app. The invitation screen shows it in place of the project's first letter.
- The language switcher is gone from these screens. You can still change the language under Preferences once you are signed in. The language shown before sign-in is English unless the browser has stored a choice.
- Fields are checked when you leave them, and an empty field stays quiet until the first submit. Submitting twice in a row sends one request. Server errors appear above the button.
- The registration form says that a password needs at least 8 characters, and the password messages are more specific.
- The invitation screen shows a loading placeholder while it checks the link.
