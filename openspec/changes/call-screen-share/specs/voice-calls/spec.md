# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Media connection grants audio in one call only`
- TO: `### Requirement: Media connection grants call media in one call only`

## MODIFIED Requirements

### Requirement: Media connection grants call media in one call only
A media connection MUST contain only a token for room name `call_<callId>` with identity equal to the user id, and MUST NOT contain a media server address. The token MUST allow subscribing and publishing the microphone, screen share video and screen share audio, MUST NOT allow publishing camera video or data, MUST NOT grant room administration, and MUST expire within 10 minutes. Only start and accept MUST return one.

#### Scenario: Token scope
- **WHEN** Bora accepts a call
- **THEN** Bora's token names room `call_<callId>`, identity Bora's id, and publish rights for the microphone, screen share and screen share audio only

#### Scenario: No camera
- **WHEN** a client holding Ada's token tries to publish a camera track
- **THEN** the media server rejects the track

#### Scenario: No address in the response
- **WHEN** Ada starts a call
- **THEN** the media connection has a `token` field and no other field
