# Spec Delta

## ADDED Requirements

### Requirement: Caller receives a personal event for each stored notification
When an in-app notification row is stored for a user, every authenticated connection of that user MUST receive one personal `notification.created` event. The event MUST carry `notificationType`, the stored notification's type, and MUST NOT carry its title, body or data. The event MUST be sent after the row is stored, even when handing its deliveries to the queue fails. Other users MUST NOT receive it.

#### Scenario: A missed call reaches every tab
- **WHEN** a `call.missed` notification is stored for Bob while Bob has two connected tabs
- **THEN** each tab receives `notification.created` with `notificationType` `call.missed`

#### Scenario: A mention carries its type
- **WHEN** a `message.mentioned` notification is stored for Bob
- **THEN** Bob's connections receive `notification.created` with `notificationType` `message.mentioned`

#### Scenario: Other users are not notified
- **WHEN** a notification is stored for Bob while Alice is connected
- **THEN** Alice's connections do not receive that `notification.created` event

#### Scenario: A queue failure still signals the stored row
- **WHEN** a notification row is stored for Bob and handing its deliveries to the queue fails
- **THEN** Bob's connections still receive `notification.created` for that row

#### Scenario: No content in the event
- **WHEN** Bob's connection receives `notification.created`
- **THEN** the event has no title, body or data of that notification

### Requirement: Caller receives a personal event when notifications become read
When marking one notification read sets its `readAt`, every authenticated connection of its owner MUST receive one personal `notification.read` event that carries `notificationType`, that notification's type. When marking all notifications read changes at least one row, every authenticated connection of the caller MUST receive one `notification.read` event without `notificationType`. A mark that changes no row, or that is rejected, MUST send nothing. Other users MUST NOT receive it.

#### Scenario: A single mark reaches another tab
- **WHEN** Bob marks his unread `message.mentioned` notification read in one tab while another tab is connected
- **THEN** both tabs receive `notification.read` with `notificationType` `message.mentioned`

#### Scenario: Mark all omits the type
- **WHEN** Bob marks all notifications read and at least one was unread
- **THEN** Bob's connections receive one `notification.read` event without `notificationType`

#### Scenario: An already read notification sends nothing
- **WHEN** Bob marks a notification read that already has `readAt`
- **THEN** no `notification.read` event is sent

#### Scenario: Mark all with nothing unread sends nothing
- **WHEN** Bob marks all notifications read and none was unread
- **THEN** no `notification.read` event is sent

#### Scenario: A rejected mark sends nothing
- **WHEN** Bob marks a notification id he does not own and receives `404`
- **THEN** no `notification.read` event is sent to Bob or to the owner

### Requirement: Reconnect refreshes the caller's notifications
After a real-time connection is newly established or re-established, the panel MUST request the caller's notification lists again, so notifications stored or marked read while the connection was down appear without a full page reload. Receiving a notification event more than once MUST NOT change what the panel shows beyond one refresh of those lists.

#### Scenario: A notification stored during a disconnect appears
- **WHEN** a notification is stored for the caller while their connection is down and the connection is then re-established
- **THEN** the panel's notification lists and badges include that notification

#### Scenario: A repeated event is harmless
- **WHEN** the panel receives the same `notification.created` event twice
- **THEN** the lists and badges show each stored notification once
