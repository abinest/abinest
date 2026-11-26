# Spec Delta

## ADDED Requirements

### Requirement: Notifications always list stored rows
Listing notifications MUST always read the caller's stored notification rows, whatever the Redis and mail configuration of the instance.

#### Scenario: A fresh instance lists normally
- **WHEN** a signed-in user lists notifications on an instance without Redis or mail
- **THEN** the page contains that user's stored notifications

### Requirement: A failed notification list stays contained
When the notification list responds with `404`, the open dropdown MUST show the active tab's empty state and its control MUST show no count. The mention control MUST do the same when the mention list responds with `404`. When the list fails with any other status and a domain error code, that dropdown MUST show the active-locale message for that code.

#### Scenario: A missing list still looks empty
- **WHEN** the notification list responds with `404`
- **THEN** the open tab shows its empty state and the bell shows no count

#### Scenario: A missing mention list still looks empty
- **WHEN** the mention list responds with `404`
- **THEN** the mention control shows its empty state and shows no count

#### Scenario: A domain list error stays in the dropdown
- **WHEN** the notification list fails with a domain error code
- **THEN** the dropdown that requested it shows the active-locale message for that code

## REMOVED Requirements

### Requirement: A disabled notification service looks empty
**Reason**: Notifications can no longer be disabled, so an instance never answers with an empty page because of a switch. See the `notification-delivery` capability.
**Migration**: The `404` and domain-error handling continues under "A failed notification list stays contained". Listing always reads stored rows under "Notifications always list stored rows".
