# call-screen-share Specification

## Purpose

Lets a participant of a voice call share their screen in the panel, shows the shared screen to the
other participant, and keeps both sides informed of the share while the call continues.

## Requirements

### Requirement: The call view offers Share during a live call
While this tab holds a call that is `ACTIVE`, the call view MUST show a Share control next to mute, with an active-locale accessible name. It MUST NOT be shown while the call is calling, ended or held elsewhere, and the call bar and directory banner MUST NOT show it.

#### Scenario: Answered call
- **WHEN** Bora has answered Ada's call and Ada is on the call view
- **THEN** Ada sees a Share control next to mute

#### Scenario: Still ringing
- **WHEN** Ada's call to Bora is still ringing
- **THEN** Ada's call view shows no Share control

#### Scenario: Away from the call view
- **WHEN** Ada is on a room page during the live call
- **THEN** the call bar and directory banner show no Share control

#### Scenario: Held on another device
- **WHEN** Ada opens the call view of a call held on another device
- **THEN** no Share control is shown

### Requirement: Share is hidden where the browser cannot capture the screen
In a browser that cannot capture the screen, the Share control MUST NOT be shown. That browser MUST still show the other participant's shared screen.

#### Scenario: Phone browser
- **WHEN** Bora is in a call on a phone browser that cannot capture the screen
- **THEN** Bora's call view has no Share control, and Bora sees Ada's screen when she shares it

### Requirement: Choosing Share starts a capture from the same action
Choosing Share MUST open the browser's screen picker as part of that user action. Picking a surface MUST start the share. Dismissing the picker MUST leave the call unchanged and show no error. Any other capture or publish failure MUST show an active-locale error, and the call MUST continue.

#### Scenario: Share a window
- **WHEN** Ada chooses Share and picks a window
- **THEN** Bora sees that window on his call view

#### Scenario: Picker dismissed
- **WHEN** Ada chooses Share and closes the picker without picking
- **THEN** no error is shown and the call continues without a share

#### Scenario: Capture fails
- **WHEN** Ada picks a surface and the share cannot start
- **THEN** Ada sees a screen share error and the call continues

### Requirement: Shared audio cannot carry the call back
A share MUST include the audio of a shared browser tab where the browser supports it. The capture MUST NOT offer system audio and MUST NOT offer the panel's own tab. Mute MUST affect only the microphone, not shared audio.

#### Scenario: Shared tab with sound
- **WHEN** Ada shares a browser tab playing a video with its audio
- **THEN** Bora hears the video's sound

#### Scenario: Whole screen
- **WHEN** Ada shares her whole screen
- **THEN** the picker does not offer system audio and Bora does not hear his own voice back

#### Scenario: Muted while sharing tab audio
- **WHEN** Ada mutes herself while sharing a tab with its audio
- **THEN** Bora stops hearing Ada's voice and still hears the tab's sound

### Requirement: Both participants can share at the same time
The Share control MUST stay enabled while the other participant is sharing. When both participants share, each call view MUST show the other's screen together with its own sharing status and Stop control.

#### Scenario: Ada shares while Bora shares
- **WHEN** Bora is sharing his screen and Ada chooses Share and picks a window
- **THEN** Ada sees Bora's screen and Bora sees Ada's window

#### Scenario: Both start at once
- **WHEN** Ada and Bora start sharing at the same moment
- **THEN** Ada sees Bora's screen and Bora sees Ada's screen

#### Scenario: One of two stops
- **WHEN** both are sharing and Ada chooses Stop
- **THEN** Ada still sees Bora's screen and Bora's call view returns to the voice layout

### Requirement: The sharer sees a status and Stop, not a preview
While this tab is sharing, the call view MUST keep the participant tiles, show an active-locale sharing status announced to assistive technology, and replace Share with a Stop control. It MUST NOT show a preview of the shared screen.

#### Scenario: Ada shares
- **WHEN** Ada starts sharing
- **THEN** her call view shows the tiles, a sharing status and a Stop control, and no image of her screen

### Requirement: A share can be stopped from the panel or the browser
Stop MUST end the share. Ending it from the browser's own control MUST update the panel in the same way. After a share ends, both call views MUST return to the voice layout and the call MUST continue with its mute state unchanged.

#### Scenario: Stop in the panel
- **WHEN** Ada chooses Stop while sharing
- **THEN** Bora's call view returns to the voice layout and the call continues

#### Scenario: Stop in the browser
- **WHEN** Ada stops sharing from the browser's own sharing bar
- **THEN** Ada's call view shows Share again and Bora's call view returns to the voice layout

### Requirement: The viewer sees the whole shared screen
While the other participant is sharing, the call view MUST show their screen large and uncropped, with an active-locale accessible label naming the sharer. The participant tiles MUST stay visible as a row of smaller tiles below the screen, keeping the speaking and muted indicators, and MUST NOT cover the screen.

#### Scenario: Wide shared screen
- **WHEN** Bora shares a wide screen and Ada's call view is narrow
- **THEN** Ada sees all of Bora's screen, scaled down, with a row of small tiles for both participants below it

#### Scenario: Speaking while sharing
- **WHEN** Bora speaks while sharing
- **THEN** Bora's small tile on Ada's view shows the speaking indicator

### Requirement: The shared screen can be shown full screen
Where the browser supports full screen for the shared screen, the viewer MUST get a full screen control with an active-locale accessible name. Where it does not, the control MUST NOT be shown. Full screen MUST show only the shared screen, without tiles. Leaving full screen MUST return to the call view.

#### Scenario: Full screen
- **WHEN** Ada chooses full screen while Bora shares
- **THEN** only Bora's screen fills Ada's display, and leaving full screen returns her to the call view with the tiles

### Requirement: The held call shows a share away from the call view
While the other participant of the held call is sharing and this tab is not on that call's view, the call bar or the directory banner, whichever shows the held call, MUST show a sharing indicator with an active-locale accessible label. It MUST NOT show the screen, and a new share MUST NOT navigate to the call view.

#### Scenario: Wide screen
- **WHEN** Bora starts sharing while Ada is on a room page with the directory visible
- **THEN** the directory banner shows that Bora is sharing and Ada stays on the room page

#### Scenario: Narrow screen
- **WHEN** Bora is sharing while Ada is on a room page with the directory in a closed drawer
- **THEN** the call bar shows that Bora is sharing

### Requirement: The held call reminds the sharer away from the call view
While this tab is sharing and is not on the call's view, the call bar or the directory banner, whichever shows the held call, MUST say in words, with an active-locale label, that the user is sharing. It MUST be distinguishable from the mark for the other participant's share.

#### Scenario: Sharer leaves the call view
- **WHEN** Ada is sharing and opens a room page
- **THEN** the directory banner or call bar says Ada is sharing

#### Scenario: Both share
- **WHEN** Ada and Bora are both sharing and Ada is on a room page
- **THEN** Ada sees both that she is sharing and that Bora is sharing, as two different marks

#### Scenario: Sharer stops from the browser
- **WHEN** Ada stops sharing from the browser's own control while on a room page
- **THEN** the mark for her own share disappears

### Requirement: Ending the call stops the capture
When this tab's call media ends for any reason, including hang-up, remote end, End & accept, connection loss and page leave, the screen capture MUST stop, so the browser no longer shows the screen as shared.

#### Scenario: Hang up while sharing
- **WHEN** Ada hangs up while sharing her screen
- **THEN** the browser no longer shows Ada's screen as shared

#### Scenario: Peer ends the call
- **WHEN** Bora hangs up while Ada is sharing
- **THEN** Ada's capture stops and her call view shows the ended state

### Requirement: Only the tab holding the call's media sees a share
A share MUST be shown only by the tab that holds the call's media. A call view, call bar or directory banner for a call held on another tab or device MUST NOT show a shared screen or sharing indicator.

#### Scenario: Second tab
- **WHEN** Bora is sharing and Ada opens her call's view in a second tab
- **THEN** that tab shows no shared screen and no sharing indicator

### Requirement: Screen share text is localized
The Share, Stop and full screen control names, the sharing status, the sharing indicator, the sharer's own sharing mark, the shared screen's label and the screen share error MUST be available in English and Turkish and follow the active locale.

#### Scenario: Turkish locale
- **WHEN** the panel locale is Turkish and Bora shares his screen
- **THEN** Ada's view and indicators name the share in Turkish
