# call-view Specification

## Purpose

Gives a voice call its own screen in the panel: a route inside the app shell that shows the call's
participants, live media signals and outcome, while the rest of the app stays usable.

## Requirements

### Requirement: Each call has a route inside the app shell
The panel MUST serve a call view at `/calls/:callId` for signed-in users, rendered inside the app shell beside the directory. The view MUST NOT dim, cover, or block the directory or any other part of the shell, and MUST NOT trap focus. An unauthenticated visit MUST redirect to sign-in like other shell routes.

#### Scenario: Directory stays usable
- **WHEN** Ada is on the call view of her live call
- **THEN** she can open a room from the directory without ending the call

#### Scenario: Signed out
- **WHEN** a signed-out visitor opens `/calls/abc`
- **THEN** the panel redirects to sign-in

### Requirement: Holding a call opens its view
When the server accepts a tab's start, accept, join, or End & accept, the panel MUST navigate that tab to the call's view as a new history entry, without waiting for audio. A join made from that call's own view MUST stay on it without a new history entry. A tab that does not hold the call MUST NOT navigate. A denied microphone, a rejected request, or a call that ended before the response MUST NOT navigate.

#### Scenario: Caller starts a call
- **WHEN** Ada starts a call from her private room with Bora
- **THEN** Ada's tab shows that call's view in the "Calling…" state

#### Scenario: Callee accepts
- **WHEN** Bora accepts Ada's call from the incoming-call card on a project page
- **THEN** Bora's tab shows that call's view

#### Scenario: Other devices stay put
- **WHEN** Bora accepts on his laptop
- **THEN** Bora's phone does not navigate

#### Scenario: Microphone denied
- **WHEN** Ada denies microphone access while starting a call
- **THEN** Ada stays on the room

#### Scenario: Audio fails to connect
- **WHEN** the server accepts Ada's start but the call audio cannot connect
- **THEN** the call ends, Ada sees the audio error, and her tab stays on the call view in the ended state

#### Scenario: Join from the room header
- **WHEN** Bora joins a group call from the group's header
- **THEN** Bora's tab shows that call's view in the live state

### Requirement: Leaving the call view keeps the call
Navigating from the call view to any other panel route MUST NOT end the call, change its mute state, or interrupt its audio. Returning to the view MUST show the call's current state.

#### Scenario: Round trip
- **WHEN** Ada leaves the call view for a project page and returns through the directory banner
- **THEN** the call is still live with the same elapsed time and mute state

### Requirement: Unknown calls redirect to the dashboard
After the panel has loaded the user's live calls, a call view whose call id is neither a live call the panel loaded for the user nor a call this tab has seen end MUST redirect to the dashboard, replacing the history entry. A live group call of a group where the user is an active participant is a live call of the user, whatever their participation. Until those calls are loaded the view MUST show a loading state and MUST NOT redirect.

#### Scenario: Someone else's call
- **WHEN** Cem opens the call view link of a call between Ada and Bora
- **THEN** the panel replaces it with the dashboard

#### Scenario: Ended call after reload
- **WHEN** Ada reloads the view of a call that ended before the reload
- **THEN** the panel replaces it with the dashboard

#### Scenario: Slow load
- **WHEN** Ada opens the view of her live call and the live calls have not loaded yet
- **THEN** a loading state shows and then the call

#### Scenario: Group call the user left
- **WHEN** Bora left a live group call and reloads its view
- **THEN** the view shows the call with a Rejoin control instead of redirecting

#### Scenario: Group call of a left group
- **WHEN** Deniz left a group and opens the view link of its live call
- **THEN** the panel replaces it with the dashboard

### Requirement: Call view shows the outgoing ringing state
While the call is `RINGING` and this tab holds it as caller, the view MUST show the other participant's label and avatar, the active-locale "Calling…" status, a ringing indicator on the callee's tile, mute, and a cancel control with an active-locale name. Cancel MUST hang the call up.

#### Scenario: Caller cancels
- **WHEN** Ada chooses Cancel while her call to Bora rings
- **THEN** the call ends as cancelled and the view shows the ended state

### Requirement: Call view shows the live state
While the call is `ACTIVE` and this tab holds it, the view MUST show the other participant's label, the time since `answeredAt`, mute and hang-up controls, and a visible muted state, all with active-locale names.

#### Scenario: Muting from the view
- **WHEN** Ada mutes herself on the call view
- **THEN** her tile shows muted, Bora stops hearing her, and the directory banner shows muted too

### Requirement: Participants are shown as tiles
The view MUST show one tile per participant whose state is `RINGING` or `JOINED`, spread over pages, with the current user first, except ringing participants that are summarised. A tile MUST show the participant's label, and their avatar or, while this tab holds the call's media and their camera is on, their camera video. The current user's tile MUST be identified with an active-locale label. Tiles MUST come from the call's participant list.

#### Scenario: Ringing callee
- **WHEN** Ada's call to Bora rings
- **THEN** the view shows Ada's tile and Bora's tile, and Bora's tile marks him as ringing

#### Scenario: Camera on
- **WHEN** Bora's camera is on during his live call with Ada
- **THEN** Ada's view shows Bora's tile with his video in place of his avatar, and his label over the video's lower edge

### Requirement: Tiles show who is speaking
While this tab holds a call's media, a participant's tile MUST show a speaking indicator while the media server reports that participant as an active speaker, and MUST remove it when the report stops. The indicator MUST NOT be announced to assistive technology and MUST NOT animate when reduced motion is requested.

#### Scenario: Peer speaks
- **WHEN** Bora speaks during the call
- **THEN** Bora's tile on Ada's view shows the speaking indicator, and it clears when he stops

### Requirement: Tiles show when the other participant is muted
While this tab holds a call's media, the other participant's tile MUST show a muted state with an active-locale accessible label while their microphone track is muted, and MUST clear it when it is unmuted.

#### Scenario: Peer mutes
- **WHEN** Bora mutes himself
- **THEN** Ada's view shows Bora's tile as muted

### Requirement: Call view shows connection quality
While this tab holds a call's media, the view MUST show this tab's connection quality as reported by the media server, with an active-locale label. A poor or lost quality MUST be visually distinct from a good one.

#### Scenario: Poor network
- **WHEN** Ada's network degrades during a call
- **THEN** Ada's view shows a poor connection label

### Requirement: Call view shows reconnecting
While this tab's media connection is reconnecting, the view MUST show an active-locale reconnecting status that is announced to assistive technology, and MUST remove it when the connection recovers. A connection that cannot recover MUST end the call as it does today.

#### Scenario: Brief drop
- **WHEN** Ada's network drops for a few seconds and recovers
- **THEN** her view shows reconnecting and then the live state again, and the call continues

### Requirement: Call view keeps the ended state until closed
When a call this tab has seen end is shown, the view MUST show the other participant's label, the active-locale outcome ("Call ended", declined, or no answer, as for the caller's ringing state), the duration when the call was answered, a control that opens the call's room, and a Close control. The ended state MUST stay until the user leaves the view.

#### Scenario: Peer hangs up
- **WHEN** Bora hangs up while Ada is on the call view
- **THEN** Ada's view shows "Call ended" with the duration and stays until she leaves

#### Scenario: No answer
- **WHEN** Ada's call to Bora times out while she is on the view
- **THEN** her view shows the no-answer message without a duration

### Requirement: Close leaves the ended view
Close MUST return to the previous panel route when the view was reached from within the panel, and MUST otherwise open the call's room. Close MUST NOT be offered while this tab holds the call or the user's participation is `RINGING` or `JOINED`.

#### Scenario: Close after navigating in
- **WHEN** Ada started the call from her room with Bora and chooses Close after it ends
- **THEN** the panel goes back to that room

#### Scenario: Close without history
- **WHEN** Ada's view is the first page of the tab and she chooses Close after the call ends
- **THEN** the panel opens the call's room

#### Scenario: Close after leaving a group call
- **WHEN** Bora left a group call that goes on, and chooses Close on its view
- **THEN** the panel leaves the call view and the call continues without Bora

### Requirement: Call view is read-only for calls held elsewhere
When the call is live, this tab holds no media for it, and the user's participation is `JOINED` or `RINGING`, the view MUST say, in the active locale, that the call is on another tab or device, or that it is ringing when the participation is `RINGING`. It MUST show the participant tiles without media signals, and MUST NOT join, mute, or hang up the call on its own. An incoming call MUST still be answered from the incoming-call card.

#### Scenario: Second tab
- **WHEN** Ada opens her live call's view in a second tab
- **THEN** that tab says the call is on another tab or device and sends nothing

#### Scenario: Accepting while viewing
- **WHEN** Bora is on the view of a call that rings for him and accepts it from the card
- **THEN** the view switches to the live state in place

### Requirement: Call view announces state changes
The view MUST expose the other participant's label as its accessible heading and MUST announce changes between the calling, live, reconnecting and ended states to assistive technology. Elapsed-time updates MUST NOT be announced.

#### Scenario: Call answered
- **WHEN** Bora answers while Ada is on the view
- **THEN** assistive technology announces that the call is live, once

### Requirement: Call view offers Join for a live group call the user is not in
When a group call is live and the user's participation is absent, `LEFT`, `DECLINED` or `MISSED`, the view MUST show the group's name, the tiles of `JOINED` participants without media signals, Open chat, Close, and a Join control. When the participation is `LEFT` it MUST say "You left the call" and name the control Rejoin; otherwise it MUST say that a call is in progress. Join MUST obtain the microphone first and switch the view to the live state in place.

#### Scenario: Hang up a group call
- **WHEN** Bora hangs up a group call that goes on without him while on its view
- **THEN** the view says "You left the call" and offers Rejoin, Open chat and Close

#### Scenario: Rejoin
- **WHEN** Bora chooses Rejoin
- **THEN** the panel asks for the microphone, joins the call, and the view shows the live state

#### Scenario: The call ends while left
- **WHEN** Bora is on the left state and the last joined participant leaves
- **THEN** the view shows the ended state

#### Scenario: Opening a call the user is not in
- **WHEN** Cem declined a group call and later opens its view while it is live
- **THEN** the view says a call is in progress, shows who is in it, and offers Join

### Requirement: Tiles are 16:9 and paged
Tiles MUST be 16:9. A page MUST hold at most 4 columns by 4 rows, and fewer when the stage cannot hold tiles at least 160px wide. When the tiles need more than one page, the view MUST show previous and next controls with active-locale names and the current and total page numbers, and every page MUST use the same tile size. The view MUST NOT scroll to reach tiles.

#### Scenario: Twenty participants on a wide screen
- **WHEN** twenty participants are `JOINED` and the stage fits 4 by 4
- **THEN** the first page shows sixteen tiles, the label reads "1 / 2", and previous is disabled

#### Scenario: Phone
- **WHEN** the same call is viewed on a stage that fits 2 columns by 4 rows
- **THEN** each page shows at most eight tiles

#### Scenario: Everyone fits
- **WHEN** four participants are `JOINED` on a wide screen
- **THEN** all four are shown and no page controls appear

#### Scenario: The last page empties
- **WHEN** Ada is on the last page and its only participant leaves
- **THEN** the view shows the new last page

### Requirement: Participants with a camera on come first
Tiles MUST be ordered as the current user, then participants whose camera is on, then the other joined participants, then ringing participants, keeping the participant list order within each. When a camera turns on or off, participants with a camera on MUST again come before those without, keeping their relative order. Without media in this tab, no camera counts as on.

#### Scenario: Camera turns on from a later page
- **WHEN** Cem, on the second page, turns his camera on
- **THEN** Cem's tile moves ahead of every tile without a camera

#### Scenario: Not holding the call
- **WHEN** Ada views a group call she has not joined
- **THEN** tiles follow the participant list order

### Requirement: A speaker on a later page comes to the first page
When a participant on a later page is speaking, the view MUST swap them with a first-page participant who is neither the current user nor speaking: one without a camera before one with, then the one silent longest. The speaker MUST stay there after they stop, until displaced. This applies whichever page is shown. When no first-page participant qualifies, the order MUST NOT change.

#### Scenario: Speaker brought forward
- **WHEN** Ece, on the second page, speaks
- **THEN** Ece takes the place of a quiet first-page participant without a camera, who takes Ece's old place

#### Scenario: Speaker stops
- **WHEN** Ece stops speaking
- **THEN** no tile moves

#### Scenario: Viewing the later page
- **WHEN** Ada is on the second page and Ece, shown there, speaks
- **THEN** Ece moves to the first page and Ada stays on the second

### Requirement: Ringing participants are summarised when tiles do not fit
When joined and ringing participants together need more than one page, ringing participants MUST NOT get tiles, and the view MUST show their count in the active locale below the tiles. Otherwise they MUST keep their ringing tiles. The count MUST disappear when nobody is ringing.

#### Scenario: Large group starts ringing
- **WHEN** Ada starts a call in a group of fifty
- **THEN** Ada sees her own tile and that 49 people are ringing

#### Scenario: Small group
- **WHEN** Ada starts a call in a group of four on a wide screen
- **THEN** the three ringing participants have tiles and no count is shown
