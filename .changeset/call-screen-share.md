---
"@abinest/api": minor
"@abinest/panel": minor
---

You can now share your screen during a voice call.

- Share and Stop are on the call screen once the call is answered. Both people can share at the same time. Camera video is still not part of calls.
- The other person sees the whole screen, with a full screen button where the browser supports it. The person sharing sees a status instead of a preview. Away from the call screen, the sidebar or call bar shows who is sharing.
- A shared browser tab can include its sound, in browsers that support it. System audio is never included, and the panel's own tab is not offered where the browser can leave it out, so the other person's voice does not echo back. Mute affects only your microphone.
- Browsers that cannot capture the screen, such as phone browsers, show no Share button and can still watch.
- The call token now allows screen share video and audio besides the microphone.
- A shared screen goes through your LiveKit server and uses far more bandwidth than voice: up to about 3 Mbit/s from the person sharing and 2.5 Mbit/s to the viewer. It uses the same media ports as call audio. There is no database migration and no new environment variable.
