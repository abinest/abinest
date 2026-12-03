# call-audio-devices Specification

## Purpose

Lets a user choose the microphone and speaker a voice call uses in the panel, remembers that choice in
the browser, and keeps the call's microphone and mute control working when devices come and go.

## Requirements

### Requirement: The call view offers a device menu
While this tab holds a call (calling or live), the call view MUST show a device control next to mute, with an active-locale accessible name. It MUST open a menu with an active-locale Microphone section and, where speaker selection is supported, a Speaker section. The directory banner and the call bar MUST NOT show it. A call held elsewhere or an ended call MUST NOT show it.

#### Scenario: Live call
- **WHEN** Ada is in a live call held by this tab and opens the call view
- **THEN** a device control is shown next to mute and opens a menu with a Microphone section

#### Scenario: Call bar
- **WHEN** Ada is in a live call and opens a room page
- **THEN** the call bar and directory banner show mute and hang-up without a device control

#### Scenario: Held on another device
- **WHEN** Ada opens the call view of a call held on another device
- **THEN** no device control is shown

### Requirement: The menu lists the available devices
Each section MUST list the browser's devices of that kind by label, plus one active-locale "System default" entry, and MUST mark the device in use. While the call follows the system default, "System default" is the marked entry. A device without a label MUST be shown with an active-locale numbered name. The lists MUST update while the menu is available when a device is connected or removed.

#### Scenario: Headset connected mid-call
- **WHEN** Ada plugs in a headset during a call
- **THEN** the Microphone section lists the headset without reopening the call view

#### Scenario: System default marked
- **WHEN** Ada has chosen no microphone and opens the menu while the call follows the system default
- **THEN** "System default" is marked in the Microphone section

#### Scenario: Chosen device marked
- **WHEN** Ada opens the menu while the call uses the headset microphone she chose
- **THEN** the headset is marked in the Microphone section

### Requirement: Choosing a microphone applies during the call
Choosing a microphone MUST make the call send audio from that device without leaving or reconnecting the call. While muted, the choice MUST be kept and MUST be the device used when the user unmutes, and the mute state MUST NOT change. When the device cannot be opened, the panel MUST show an active-locale error and MUST keep the previous device.

#### Scenario: Switch while unmuted
- **WHEN** Ada chooses her headset microphone during a live call
- **THEN** Bora hears Ada through the headset and the call continues

#### Scenario: Switch while muted
- **WHEN** Ada is muted, chooses her headset microphone, then unmutes
- **THEN** she stays muted until she unmutes, and Bora then hears her through the headset

#### Scenario: Device fails to open
- **WHEN** Ada chooses a microphone that another application holds exclusively
- **THEN** an error is shown and the call keeps using the previous microphone

### Requirement: Choosing a speaker applies during the call
Where the browser can route audio output, choosing a speaker MUST play the call's remote audio on that device without leaving the call, including for participants who join later. Where the browser cannot, the Speaker section MUST be absent and remote audio MUST play on the default output. Ringtones and notification sounds MUST NOT follow this choice.

#### Scenario: Supported browser
- **WHEN** Ada chooses her headset as speaker in a browser that supports output selection
- **THEN** Bora's voice plays through the headset

#### Scenario: Unsupported browser
- **WHEN** Ada opens the menu in a browser that cannot select an audio output
- **THEN** the menu shows only the Microphone section

### Requirement: The chosen devices are remembered in the browser
An explicit choice MUST be stored in this browser and MUST be used by the next call started or accepted in it, including after a reload. Choosing "System default" MUST clear the stored choice for that kind. A device change made by the system, such as a fallback after removal, MUST NOT change the stored choice. Nothing MUST be sent to the server.

#### Scenario: Next call
- **WHEN** Ada chose her headset microphone in one call and later accepts another call in the same browser
- **THEN** the new call captures from the headset

#### Scenario: Back to default
- **WHEN** Ada chooses "System default" for the microphone
- **THEN** her next call captures from the system default microphone

### Requirement: A missing remembered device falls back to the default
When a stored device is not present at the start of a call, the call MUST use the system default device of that kind and MUST NOT fail or show an error for that reason. The stored choice MUST be kept, so the device is used again once it is present.

#### Scenario: Headset unplugged between calls
- **WHEN** Ada's stored microphone is her headset and she starts a call with the headset unplugged
- **THEN** the call captures from the default microphone without an error

#### Scenario: Headset back
- **WHEN** Ada plugs the headset in again and starts another call
- **THEN** the call captures from the headset

### Requirement: Losing the active microphone recovers the call
When the microphone in use disappears during a call, the call MUST continue sending audio from another available microphone without user action and without leaving the call. When no microphone is available, the call MUST become muted. Unmuting MUST then try to capture again and, on failure, MUST show the existing active-locale microphone error.

#### Scenario: Headset unplugged mid-call
- **WHEN** Ada unplugs her headset during an unmuted live call and a built-in microphone exists
- **THEN** Bora keeps hearing Ada through the built-in microphone

#### Scenario: No microphone left
- **WHEN** Ada unplugs the only microphone during a live call
- **THEN** the call becomes muted and unmuting shows the microphone error until a microphone is available

### Requirement: The mute control shows the published microphone's state
Every mute control and muted indicator for the held call (call view, directory banner, call bar, the user's tile) MUST reflect whether the published microphone is muted, including when the system mutes it. Toggling mute MUST unmute a microphone the system muted and MUST restore audio when a microphone is available.

#### Scenario: System mute is visible
- **WHEN** Ada's only microphone is removed during a call
- **THEN** every mute control shows Ada as muted

#### Scenario: Unmute after recovery
- **WHEN** the call was muted because the microphone was removed, Ada plugs it back in and unmutes
- **THEN** Bora hears Ada again

### Requirement: Hanging up releases the microphone
When this tab's call media ends for any reason (hang-up, cancel, decline of a waiting call with End & accept, remote end, connection loss or page leave), every microphone the call opened MUST be released, so the browser no longer shows the microphone as in use. This MUST hold after any number of device switches and audio settings changes, including a switch or change still in progress when the call ends.

#### Scenario: After switching devices
- **WHEN** Ada switches microphones twice during a call and then hangs up
- **THEN** the browser shows no microphone in use

#### Scenario: Ending during a switch
- **WHEN** Ada chooses a new microphone and the call ends before the device opens
- **THEN** the browser shows no microphone in use once the switch settles

#### Scenario: After audio settings changes
- **WHEN** Ada turns noise suppression off and on again during a call and then hangs up
- **THEN** the browser shows no microphone in use

#### Scenario: Ending during a settings change
- **WHEN** Ada turns noise suppression on and the call ends before the microphone reopens
- **THEN** the browser shows no microphone in use once the change settles

### Requirement: Device text is localized
The device control's name, section titles, "System default", numbered device names and the device errors MUST be available in English and Turkish and follow the active locale.

#### Scenario: Turkish locale
- **WHEN** the panel locale is Turkish and Ada opens the device menu
- **THEN** the control name, section titles and "System default" are shown in Turkish
