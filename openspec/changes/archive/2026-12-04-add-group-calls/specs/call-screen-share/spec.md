# Spec Delta

## MODIFIED Requirements

### Requirement: Both participants can share at the same time
In a private room call, the Share control MUST stay enabled while the other participant is sharing. When both participants share, each call view MUST show the other's screen together with its own sharing status and Stop control. Group calls follow the one-share rule instead.

#### Scenario: Ada shares while Bora shares
- **WHEN** Bora is sharing his screen and Ada chooses Share and picks a window
- **THEN** Ada sees Bora's screen and Bora sees Ada's window

#### Scenario: Both start at once
- **WHEN** Ada and Bora start sharing at the same moment
- **THEN** Ada sees Bora's screen and Bora sees Ada's screen

#### Scenario: One of two stops
- **WHEN** both are sharing and Ada chooses Stop
- **THEN** Ada still sees Bora's screen and Bora's call view returns to the voice layout

## ADDED Requirements

### Requirement: A group call has one share at a time
In a group call, the Share control MUST stay enabled while another participant shares. Choosing it then MUST first ask for confirmation with an active-locale message naming the current sharer and saying that their share will end. Cancelling MUST change nothing. Confirming MUST open the screen picker as part of that action. Dismissing the picker MUST leave the current share running.

#### Scenario: Confirmation names the sharer
- **WHEN** Cem is sharing in a group call and Ada chooses Share
- **THEN** Ada is asked to confirm that Cem is sharing and that Cem's share will end

#### Scenario: Cancelled
- **WHEN** Ada cancels that confirmation
- **THEN** no picker opens and everyone still sees Cem's screen

#### Scenario: Picker dismissed after confirming
- **WHEN** Ada confirms and then closes the picker without picking
- **THEN** Cem's share continues

#### Scenario: Nobody else is sharing
- **WHEN** nobody is sharing in a group call and Ada chooses Share
- **THEN** the picker opens without a confirmation

### Requirement: A new share in a group call replaces the earlier one
When a participant's share starts in a group call while another participant is sharing, the earlier sharer's tab MUST stop its share, and every call view MUST show the new share. If two shares start at the same moment, at most one MUST remain.

#### Scenario: Ada takes over
- **WHEN** Ada confirms and picks a window while Cem is sharing
- **THEN** Cem's capture stops and Bora sees Ada's window

#### Scenario: Two start together
- **WHEN** Ada and Cem start sharing at the same moment in a group call
- **THEN** at most one of the two shares is still running afterwards

### Requirement: The replaced sharer is told why their share stopped
When this tab's share stops because another participant started sharing, the panel MUST show an active-locale notice naming that participant, announced to assistive technology. A share the user stopped themselves MUST NOT show it.

#### Scenario: Cem is replaced
- **WHEN** Ada's share replaces Cem's
- **THEN** Cem sees a notice that Ada started sharing and his share stopped

### Requirement: A group call names the sharer
In a group call, the shared screen's label and the sharing indicator in the call bar or directory banner MUST name the participant who is sharing, not the group.

#### Scenario: Away from the call view
- **WHEN** Cem shares in a group call while Ada is on a room page
- **THEN** the directory banner's sharing indicator names Cem
