# Spec Delta

## MODIFIED Requirements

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
