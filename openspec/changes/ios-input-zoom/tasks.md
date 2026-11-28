# Tasks

## 1. Branch

- [x] 1.1 Create git branch `fix/ios-input-zoom` from `origin/main`; verify `git branch --show-current` prints it

## 2. iOS viewport limit

- [x] 2.1 Add a module under `apps/panel/src/lib/` that detects iOS and appends `maximum-scale=1` to the viewport meta tag, as described in design.md, with a spec in `apps/panel/test/lib/` covering the iPhone, iPad, iPod, touch Macintosh, desktop Mac, Android and Windows or Linux scenarios, including that existing tag values are kept and the tag is unchanged outside iOS; verify the panel `test`, `lint` and `typecheck` tasks pass through Turbo
- [x] 2.2 Call the module from `apps/panel/src/main.ts` before `app.mount`, leaving `apps/panel/index.html` unchanged; verify the panel `test`, `lint`, `typecheck` and `build` tasks pass through Turbo

## 3. Changeset

- [x] 3.1 Add a patch changeset for `@abinest/panel` in `.changeset/` saying that iOS no longer zooms on input focus and that some non-Safari browsers on iOS may block pinch zoom; verify `pnpm exec changeset status` lists the package

## 4. Pull request

- [x] 4.1 Commit the remaining work, push the branch, and open a pull request against `main`

## Workflow follow-up

- Before merge, run the Manual verification list in design.md on a real iPhone or the iOS Simulator and note the results in the pull request.
