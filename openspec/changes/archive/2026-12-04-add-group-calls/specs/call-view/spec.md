# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
