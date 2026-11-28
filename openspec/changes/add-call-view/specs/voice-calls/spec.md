# Spec Delta

## MODIFIED Requirements

### Requirement: Caller sees one ringing state
While the user's outgoing call is `RINGING`, the panel MUST show an active-locale "Calling…" state. It MUST change only when the call leaves `RINGING`: to the in-call state on `ACTIVE`, or to an active-locale declined or no-answer message on `ENDED`. The call view MUST show these states for the call it shows; the directory banner and call bar MUST show them elsewhere. A `CALL_IN_PROGRESS` start response MUST show the existing live call.

#### Scenario: Offline callee
- **WHEN** Ada calls an offline Bora
- **THEN** Ada sees "Calling…" for 30 seconds and then the no-answer message

#### Scenario: Declined on another page
- **WHEN** Ada leaves the call view while her call rings and Bora declines
- **THEN** the call bar shows the declined message

### Requirement: The call bar persists across routes
While a connection holds a live call, every authenticated route MUST show it with the other participant's label, "Calling…" or the time since `answeredAt`, mute, hang-up, and a visible muted state, all with active-locale names. Where the directory is always visible, its banner MUST carry this and the floating call bar MUST show only waiting callers and the end notice; elsewhere the call bar MUST carry it. On the held call's own call view, the view carries it: the call bar MUST NOT repeat the held call or its end notice, and MUST still show waiting callers. Activating the participant in the call bar MUST open the call view. Navigating MUST NOT interrupt audio.

#### Scenario: Navigating during a call
- **WHEN** Ada opens another room during an active call
- **THEN** the call stays visible and audio continues

#### Scenario: Wide screen shows the call once
- **WHEN** Ada is on a call with the directory always visible
- **THEN** the directory banner shows the call and no floating call bar is shown

#### Scenario: Second caller on a wide screen
- **WHEN** Cem calls Ada during that call
- **THEN** the floating call bar shows Cem with Decline and End & accept, without repeating the held call

#### Scenario: Narrow screen
- **WHEN** Ada is on a call and the directory is in a closed drawer
- **THEN** the call bar shows the call without covering the page's own header

#### Scenario: Narrow screen on the call view
- **WHEN** Ada is on her held call's view with the directory in a closed drawer
- **THEN** no call bar shows the held call

#### Scenario: Second caller on the call view
- **WHEN** Cem calls Ada while she is on her call's view
- **THEN** the call bar shows Cem with Decline and End & accept

#### Scenario: Return from the call bar
- **WHEN** Ada is on a narrow screen on another page and activates the participant in the call bar
- **THEN** the panel opens the call view and the call continues

### Requirement: The directory shows the held call above the account menu
While a tab holds a live call, the directory MUST show a call banner directly above the account menu. It MUST show the other participant's label, the "Calling…" state or the elapsed time, mute and hang-up controls, and MUST open the call view when the participant is activated. While the held call's own call view is shown, the banner MUST be absent. Without a held call it MUST be absent.

#### Scenario: Return to the call's room
- **WHEN** Ada is on another page during a call and activates the participant in the banner
- **THEN** the panel opens the call view instead of the room, and the call continues

#### Scenario: On the call view
- **WHEN** Ada is on her held call's view
- **THEN** the directory shows no call banner

#### Scenario: Call on another device
- **WHEN** Ada's call is held by another tab or device
- **THEN** this tab shows no call banner
