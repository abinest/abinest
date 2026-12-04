---
"@abinest/api": minor
"@abinest/panel": minor
---

You can now turn your camera on during a voice call.

- The camera button is on the call screen once the call is answered. The camera is off when every call starts. Your browser asks for access the first time you turn it on, and the call continues with audio if it is denied or no camera is available.
- Video takes the avatar's place on the call screen and shows the whole picture without cropping. Your own preview is mirrored. While a screen is shared, the small tiles show the video too.
- Leaving the call screen keeps the camera on. The sidebar or call bar then shows a button that turns it off.
- Turning the camera off or ending the call stops the camera.
- The call token now allows camera video. A call that is already running during the upgrade cannot turn the camera on.
- Camera video goes through your LiveKit server and uses far more bandwidth than voice: up to about 2.3 Mbit/s from each person with the camera on and 1.7 Mbit/s to the viewer. It uses the same media ports as call audio. There is no database migration and no new environment variable.
- The microphone now also asks the browser for voice isolation, in browsers that support it.
