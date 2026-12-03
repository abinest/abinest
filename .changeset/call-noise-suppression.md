---
"@abinest/panel": minor
---

Calls now remove background noise from your microphone.

- The audio settings button is next to the microphone and speaker menu on the call screen. Changes apply during the call, without reconnecting or changing whether you are muted.
- Noise suppression is on by default and replaces the browser's own noise suppression and voice isolation. Echo cancellation and automatic gain control stay on.
- A noise gate can silence your microphone between words. It is off by default and works only while noise suppression is on.
- Gate sensitivity is Auto by default. In Manual you set the threshold on a bar that shows your voice level.
- Processing runs in your browser and the settings are saved there. In a browser that cannot run it, the call continues with the browser's own filters and the audio settings say so.
- There is no database migration and no new environment variable.
