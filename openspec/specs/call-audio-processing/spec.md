# call-audio-processing Specification

## Purpose

Processes the outgoing call microphone in the panel to remove background noise and silence the audio
between speech, and lets the user control that processing from the call view.

## Requirements

### Requirement: The call view offers audio settings
While this tab holds a call (calling or live), the call view MUST show an audio settings control next to the device control, with an active-locale accessible name. It MUST open a popover with the noise suppression, noise gate and gate sensitivity controls. The directory banner and the call bar MUST NOT show it. A call held elsewhere or an ended call MUST NOT show it. The device menu MUST NOT contain these controls.

#### Scenario: Live call
- **WHEN** Ada is in a live call held by this tab and opens the call view
- **THEN** an audio settings control is shown next to the device control and opens a popover with the three settings

#### Scenario: Call bar
- **WHEN** Ada is in a live call and opens a room page
- **THEN** the call bar and directory banner show no audio settings control

#### Scenario: Held on another device
- **WHEN** Ada opens the call view of a call held on another device
- **THEN** no audio settings control is shown

### Requirement: Noise suppression processes the outgoing microphone
While noise suppression is on, the panel MUST remove background noise from the microphone audio it sends, using processing that runs in the browser. It MUST NOT process incoming audio. Noise suppression MUST be on in a browser with no stored choice.

#### Scenario: Default on
- **WHEN** Ada starts her first call in a browser with no stored choice
- **THEN** the popover shows noise suppression on and Bora hears Ada with the fan noise behind her removed

#### Scenario: Turned off
- **WHEN** Ada turns noise suppression off
- **THEN** Bora hears Ada's audio with only the browser's built-in filters applied

### Requirement: Browser filters follow noise suppression
While noise suppression is on, the microphone MUST be captured with echo cancellation and automatic gain control, and without the browser's noise suppression and voice isolation, so the audio is not denoised twice. While it is off, the microphone MUST be captured with echo cancellation, automatic gain control, noise suppression and voice isolation. Both MUST hold for the chosen device and after any device switch.

#### Scenario: Suppression on
- **WHEN** Ada is in a call with noise suppression on
- **THEN** her microphone is captured with echo cancellation and automatic gain control, and without browser noise suppression or voice isolation

#### Scenario: After a device switch
- **WHEN** Ada has noise suppression on and switches to her headset microphone
- **THEN** the headset is captured with the same filters and its audio is still processed

### Requirement: The noise gate silences the audio between speech
While the noise gate and noise suppression are both on, the panel MUST send silence while the processed level stays below the gate threshold, and MUST send audio again once it rises above it. The noise gate MUST be off in a browser with no stored choice. While noise suppression is off, the gate control MUST be disabled, the gate MUST NOT run, and the user's gate choice MUST be kept.

#### Scenario: Silence between sentences
- **WHEN** Ada has the noise gate on and stops talking while typing
- **THEN** Bora hears silence and Ada's tile on Bora's view shows no speaking indicator

#### Scenario: Choice kept while suppression is off
- **WHEN** Ada has the noise gate on, turns noise suppression off, then turns it back on
- **THEN** the gate control is disabled while suppression is off, and the gate is on again afterwards

### Requirement: Gate sensitivity is automatic or manual
While the noise gate and noise suppression are both on, the popover MUST offer gate sensitivity as Auto or Manual, with Auto in a browser with no stored choice. Otherwise it MUST NOT show the sensitivity choice or the level bar. In Auto the gate MUST use fixed thresholds chosen by the panel. In Manual the gate MUST open at the threshold the user set.

#### Scenario: Gate off
- **WHEN** Ada opens the popover with the noise gate off
- **THEN** no sensitivity choice and no level bar are shown

#### Scenario: Default Auto
- **WHEN** Ada turns on the noise gate for the first time
- **THEN** gate sensitivity is Auto and no level bar is shown

#### Scenario: Manual threshold
- **WHEN** Ada chooses Manual and moves the threshold handle further to the right
- **THEN** quieter sounds no longer open the gate

### Requirement: A level bar shows the voice level against the threshold
Only in Manual sensitivity, the popover MUST show the processed microphone's level and the threshold handle on one track, updating while visible. The level MUST be green while it passes the gate and neutral while below the threshold. It MUST NOT show decibel values. Manual without a stored threshold MUST start at the automatic threshold. The level MUST NOT be announced to assistive technology.

#### Scenario: Speaking moves the bar
- **WHEN** Ada has Manual sensitivity, opens the popover and speaks
- **THEN** the bar rises with her voice and falls when she stops, and no decibel value is shown

#### Scenario: Below the threshold
- **WHEN** Ada's background noise stays below the threshold
- **THEN** the level is shown in a neutral colour, and turns green when her voice passes the handle

#### Scenario: Muted
- **WHEN** Ada is muted and opens the popover in Manual sensitivity
- **THEN** the bar shows no level

#### Scenario: First switch to Manual
- **WHEN** Ada chooses Manual for the first time
- **THEN** the bar appears with the handle at the automatic threshold

### Requirement: Settings apply during the call
A change to any setting MUST take effect during the call without leaving or reconnecting it, and MUST NOT change the mute state. While a change is being applied, the popover controls MUST be disabled. When the microphone cannot be reopened for a change, the panel MUST show the existing active-locale microphone error, MUST restore the previous setting, and the call MUST continue as in microphone loss.

#### Scenario: Toggle while unmuted
- **WHEN** Ada turns noise suppression off during a live call
- **THEN** the call continues without reconnecting and Bora keeps hearing Ada

#### Scenario: Toggle while muted
- **WHEN** Ada is muted and turns the noise gate on
- **THEN** she stays muted, and the gate applies to her audio once she unmutes

### Requirement: The settings are remembered in the browser
Each change MUST be stored in this browser and MUST be used by the next call started or accepted in it, including after a reload. The manual threshold MUST be kept while Auto is chosen. Nothing MUST be sent to the server. When the browser cannot store the choice, the call MUST continue with the setting applied.

#### Scenario: Next call
- **WHEN** Ada turned on the noise gate with a manual threshold in one call and accepts another call in the same browser
- **THEN** the new call starts with the gate on at the same threshold

#### Scenario: Another browser
- **WHEN** Ada starts a call in a different browser
- **THEN** that call uses the defaults

### Requirement: Unavailable processing falls back to the browser filters
When the processing cannot start or stops working, the call MUST NOT fail and MUST continue with the browser's built-in filters, as when noise suppression is off. The popover MUST then say, in the active locale, that noise suppression is not supported in this browser, and MUST disable its controls for the rest of that call. The stored choices MUST NOT change.

#### Scenario: Unsupported browser
- **WHEN** Ada starts a call in a browser that cannot run the processing
- **THEN** the call connects, Bora hears Ada through the browser's filters, and the popover shows the not-supported note with disabled controls

#### Scenario: Next call tries again
- **WHEN** the processing failed in one call and Ada starts another call
- **THEN** the panel tries to start the processing again with her stored choices

### Requirement: Audio settings text is localized
The control's name, the setting labels, the sensitivity options, the sensitivity control's accessible name, and the not-supported note MUST be available in English and Turkish and follow the active locale.

#### Scenario: Turkish locale
- **WHEN** the panel locale is Turkish and Ada opens the audio settings
- **THEN** the control name, labels, options and any not-supported note are shown in Turkish
