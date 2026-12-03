# Spec Delta

## REMOVED Requirements

### Requirement: Media connection grants call media in one call only
**Reason**: Its "No camera" scenario no longer holds: the token now allows camera video. A MODIFIED block cannot drop a scenario, so the requirement is replaced under a new name.
**Migration**: Replaced by "Media connection grants call audio and video in one call only", which keeps every other rule.

## ADDED Requirements

### Requirement: Media connection grants call audio and video in one call only
A media connection MUST contain only a token for room name `call_<callId>` with identity equal to the user id, and MUST NOT contain a media server address. The token MUST allow subscribing and publishing the microphone, camera video, screen share video and screen share audio, MUST NOT allow publishing data, MUST NOT grant room administration, and MUST expire within 10 minutes. Only start and accept MUST return one.

#### Scenario: Token scope
- **WHEN** Bora accepts a call
- **THEN** Bora's token names room `call_<callId>`, identity Bora's id, and publish rights for the microphone, camera, screen share and screen share audio only

#### Scenario: Camera allowed
- **WHEN** a client holding Ada's token publishes a camera track
- **THEN** the media server accepts the track

#### Scenario: No data
- **WHEN** a client holding Ada's token tries to publish data
- **THEN** the media server rejects it

#### Scenario: No address in the response
- **WHEN** Ada starts a call
- **THEN** the media connection has a `token` field and no other field
