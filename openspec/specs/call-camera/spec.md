# call-camera Specification

## Purpose

Lets a participant of a voice call turn their camera on and off in the panel, shows camera video in
the participant tiles, and makes sure the camera is released whenever it is turned off or the call
ends.

## Requirements

### Requirement: The call view offers a camera control during a live call
While this tab holds a call that is `ACTIVE`, the call view MUST show a camera control with an active-locale accessible name that says whether it turns the camera on or off. It MUST NOT be shown while the call is calling, ended or held elsewhere.

#### Scenario: Answered call
- **WHEN** Bora has answered Ada's call and Ada is on the call view
- **THEN** Ada sees a camera control named for turning the camera on

#### Scenario: Still ringing
- **WHEN** Ada's call to Bora is still ringing
- **THEN** Ada's call view shows no camera control

#### Scenario: Held on another device
- **WHEN** Ada opens the call view of a call held on another device
- **THEN** no camera control is shown

### Requirement: Every call starts with the camera off
The camera MUST be off when this tab starts, accepts, or ends a call and accepts another with End & accept. The camera state of an earlier call MUST NOT carry over.

#### Scenario: End & accept
- **WHEN** Ada has her camera on and accepts Cem's waiting call with End & accept
- **THEN** the call with Cem starts with Ada's camera off

### Requirement: Turning the camera on asks for access from that action
Turning the camera on MUST ask the browser for camera access the first time in a call, and MUST start sending video when access is granted. If access is denied or no camera can be opened, the panel MUST show an active-locale error, the camera MUST stay off, and the call MUST continue with audio.

#### Scenario: First use
- **WHEN** Ada turns her camera on for the first time and allows access
- **THEN** Bora sees Ada's video on her tile

#### Scenario: Access denied
- **WHEN** Ada turns her camera on and denies access
- **THEN** Ada sees a camera error, her camera control still offers to turn it on, and the call continues

#### Scenario: No camera
- **WHEN** Ada turns her camera on and her device has no camera
- **THEN** Ada sees a camera error and the call continues

#### Scenario: Media server refuses the camera
- **WHEN** Ada turns her camera on in a call whose media connection does not allow camera video
- **THEN** Ada sees a camera error, her camera stays off, and the call continues

### Requirement: Turning the camera off stops the device
Turning the camera off MUST stop sending video and MUST stop the camera device, so the browser no longer shows the camera as in use. Turning it on again MUST open the camera again. Neither MUST change the mute state or interrupt audio.

#### Scenario: Off
- **WHEN** Ada turns her camera off
- **THEN** Bora's view shows Ada's avatar and Ada's browser shows no camera in use

#### Scenario: On again
- **WHEN** Ada turns her camera off and on again while muted
- **THEN** Bora sees Ada's video again and Ada is still muted

### Requirement: A camera that stops by itself turns the camera off
When the camera device stops during a call and cannot be reopened, for example because it was unplugged, the panel MUST show the camera as off on both sides, and the call MUST continue.

#### Scenario: Unplugged camera
- **WHEN** Ada's only camera is unplugged while it is on
- **THEN** Ada's camera control offers to turn it on, Bora's view shows Ada's avatar, and the call continues

### Requirement: Tiles show camera video in place of the avatar
While a participant's camera is on, their tile on the call view MUST show their video in place of the avatar, filling the tile, with an active-locale accessible label naming the participant. The video MUST show the whole frame without cropping, in landscape and portrait. The tile's label, the current-user mark, the speaking indicator and the muted state MUST stay visible. A tile without video MUST show the avatar.

#### Scenario: Peer turns the camera on
- **WHEN** Bora turns his camera on
- **THEN** Ada's view shows Bora's video on his tile, with his label over its lower edge

#### Scenario: Portrait phone video
- **WHEN** Bora sends portrait video from a phone
- **THEN** Ada sees all of Bora's frame on his tile, without any part cut off

#### Scenario: Speaking and muted with video
- **WHEN** Bora's camera is on, he is muted, and then he unmutes and speaks
- **THEN** Ada sees the muted state on Bora's video and then the speaking indicator around it

#### Scenario: Peer turns the camera off
- **WHEN** Bora turns his camera off
- **THEN** Ada's view shows Bora's avatar on his tile

### Requirement: The user sees their own video mirrored
While this tab's camera is on, the user's own tile MUST show their own video mirrored horizontally. The other participant's video MUST NOT be mirrored.

#### Scenario: Own preview
- **WHEN** Ada turns her camera on
- **THEN** Ada's own tile shows her video mirrored, and Bora sees it unmirrored

### Requirement: Small tiles beside a shared screen keep camera video
While a shared screen is shown on the call view, the small participant tiles below it MUST be 16:9 and MUST show a participant's camera video while their camera is on, and their avatar otherwise.

#### Scenario: Share during video
- **WHEN** Bora's camera is on and he starts sharing his screen
- **THEN** Ada sees Bora's screen with small tiles below it, and Bora's tile still shows his video

#### Scenario: Share stops
- **WHEN** Bora stops sharing while his camera is on
- **THEN** Ada's view shows Bora's video on his full-size tile

### Requirement: Leaving the call view keeps the camera on
Navigating from the call view to another panel route MUST NOT turn the camera off. Returning to the call view MUST show the current video.

#### Scenario: Round trip
- **WHEN** Ada has her camera on, opens a room page, and returns to the call view
- **THEN** Bora saw Ada's video throughout, and Ada's tile shows her video again

### Requirement: The held call offers to turn the camera off away from the call view
While this tab's camera is on and the call view is not shown, the call bar or the directory banner, whichever shows the held call, MUST show a control that turns the camera off, with an active-locale accessible name. It MUST NOT be shown while the camera is off, and MUST NOT turn the camera on. Neither MUST show any video.

#### Scenario: Turning off from the banner
- **WHEN** Ada has her camera on, is on a room page, and chooses the camera control in the directory banner
- **THEN** Ada's camera turns off and the control disappears from the banner

#### Scenario: Camera off
- **WHEN** Ada's camera is off and she is on a room page
- **THEN** neither the call bar nor the directory banner shows a camera control

### Requirement: The other participant's camera is not shown away from the call view
When the other participant turns their camera on or off and this tab is not on the call view, the panel MUST NOT navigate to the call view and MUST NOT show a camera mark in the call bar or the directory banner.

#### Scenario: Peer turns the camera on
- **WHEN** Bora turns his camera on while Ada is on a room page
- **THEN** Ada stays on the room page and the directory banner looks the same as before

### Requirement: Ending the call stops the camera
When this tab's call media ends for any reason, including hang-up, remote end, End & accept, connection loss and page leave, the camera MUST stop, so the browser no longer shows the camera as in use. A camera that opens after the call has ended MUST be stopped at once and MUST NOT be sent.

#### Scenario: Hang up with the camera on
- **WHEN** Ada hangs up while her camera is on
- **THEN** Ada's browser shows no camera in use

#### Scenario: Access granted after the call ended
- **WHEN** Ada turns her camera on, Bora hangs up while the browser still asks for camera access, and Ada then allows access
- **THEN** Ada's camera stops at once and Bora never receives video

### Requirement: Only the tab holding the call's media shows video
Camera video MUST be shown only by the tab that holds the call's media. A call view for a call held on another tab or device MUST NOT show video and MUST NOT offer the camera control.

#### Scenario: Second tab
- **WHEN** Bora's camera is on and Ada opens her call's view in a second tab
- **THEN** that tab shows Bora's avatar and no camera control

### Requirement: Camera text is localized
The camera control names, the video labels and the camera error MUST be available in English and Turkish and follow the active locale.

#### Scenario: Turkish locale
- **WHEN** the panel locale is Turkish and Ada is on the call view of an answered call
- **THEN** the camera control's name is shown in Turkish

### Requirement: Only cameras on screen are received
This tab MUST receive another participant's camera video only while their tile is on the shown page of the call view. Away from the call view it MUST receive none. Pausing reception MUST NOT change whether their camera counts as on, their place in the order, or any audio, and MUST NOT affect what others receive.

#### Scenario: Camera on a later page
- **WHEN** Cem's camera is on and Cem's tile is on the second page while Ada views the first
- **THEN** Ada's tab does not download Cem's video

#### Scenario: Turning to that page
- **WHEN** Ada goes to the second page
- **THEN** Cem's video plays on Cem's tile

#### Scenario: Leaving the call view
- **WHEN** Ada opens a room page during the call and later returns
- **THEN** no camera was downloaded while she was away, and the shown cameras play again
