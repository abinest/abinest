# Design

## Context

See proposal.md for the problem. `apps/panel/index.html` ships `width=device-width, initial-scale=1.0`, and nothing changes it at runtime. `apps/panel/src/main.ts` creates and mounts the app. The panel has no shared platform detection: the two user agent checks in the directory search components match Mac and iOS together to label a keyboard shortcut, so they cannot be reused here.

## Goals / Non-Goals

**Goals:**
- Stop focus zoom for every field in the panel document, including the message editor and plugin UI, without touching each control.

**Non-Goals:**
- Fixing layout shifts that the on-screen keyboard causes without zoom.
- A general platform detection utility, or changing the existing shortcut checks.

## Decisions

### Limit the viewport scale instead of enlarging fields
Raising fields to 16px on iOS also stops the zoom and leaves the scale limit alone. It was rejected: it needs overrides across Naive UI controls, the TipTap editor and plugin inputs, and it changes the panel's typography.

### Apply to all of iOS
Two alternatives were considered:
- **Safari only:** keeps pinch zoom everywhere, but other iOS browsers keep zooming on focus, and telling them apart by user agent is fragile.
- **Only while a field is focused:** keeps pinch zoom the rest of the time, but the limit has to be in place before WebKit handles the focus. That depends on event timing and has not been tried on a device.

### Rewrite the tag at runtime
`index.html` is static and shared by all platforms, so the value is added from script. A module under `src/lib/` holds a detection function that takes the user agent and touch point count, and a function that appends `maximum-scale=1` to the viewport tag when detection matches. `main.ts` calls it before `app.mount`, so no field can be focused before the limit applies.

The module takes its browser objects as arguments and imports nothing through the `@/` alias. That lets its spec run under `node --test` in `apps/panel/test/lib`, like the other pure logic specs, without a DOM.

## Risks / Trade-offs

- [`WKWebView` honors scale limits by default, so some iOS browsers and in-app browsers may block pinch zoom] → Accepted. Safari ignores the limit for pinch zoom. Record what Chrome on iOS does during manual verification.
- [The behavior of Safari and `WKWebView` above has not been verified on a device] → Manual verification below. If pinch zoom fails in Safari, the approach has to be revisited before merge.
- [Detection relies on the user agent, which Apple may change] → A miss only brings back the current zoom behavior.

## Manual verification

Run on a real iPhone or the iOS Simulator. jsdom and desktop mobile emulation do not reproduce the zoom.

- Safari: focusing a login field, a search field and the message editor does not zoom the page.
- Safari: pinch zoom still works.
- Chrome on iOS, if available: check both of the above and record the result in the pull request.
- Android or desktop: the viewport tag in the inspector matches `index.html`.
