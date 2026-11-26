# notification-delivery Specification

## Purpose

Defines how a notification is stored and delivered: always on, in-app for everyone, email when the admin has enabled it, SMS when the environment flag is on, and handled by a Redis-backed queue when one is configured or in the API process when it is not.

## Requirements

### Requirement: Notifications are always on
The API MUST create and store every notification that a feature asks for, on every instance. It MUST NOT read a `NOTIFICATION_ENABLED` variable. An instance without Redis and without mail MUST still store and list in-app notifications.

#### Scenario: Default install
- **WHEN** an instance has no `REDIS_URL` and no mail settings and a user is mentioned
- **THEN** that user has one unread `message.mentioned` notification in the inbox

#### Scenario: Leftover switch
- **WHEN** the API starts with `NOTIFICATION_ENABLED=false`
- **THEN** boot succeeds and notifications are still stored

### Requirement: Every notification is delivered in-app
Every notification MUST get an in-app delivery. The in-app delivery MUST NOT depend on mail settings or on Redis, and it MUST end as `SENT`.

#### Scenario: In-app without Redis
- **WHEN** a notification is created on an instance without `REDIS_URL`
- **THEN** its in-app delivery ends as `SENT` and the notification appears in the recipient's inbox

### Requirement: Email delivery follows the settings
A notification MUST also get an email delivery only when `mail.enabled` and `notifications.emailEnabled` are both `true` at the moment the notification is created. Otherwise it MUST get no email delivery. If either setting is turned off before the email is sent, that delivery MUST end as `FAILED` with a disabled reason and no SMTP connection MUST be opened.

#### Scenario: Email enabled
- **WHEN** mail and notification email are enabled and a user is mentioned
- **THEN** the notification has an in-app delivery and an email delivery, and the recipient's address receives one message

#### Scenario: Email not enabled
- **WHEN** `notifications.emailEnabled` is `false` and a user is mentioned
- **THEN** the notification has an in-app delivery and no email delivery, and no email is sent

#### Scenario: Mail switched off before sending
- **WHEN** an email delivery is waiting and an admin sets `mail.enabled` to `false`
- **THEN** that email delivery ends as `FAILED` with a disabled reason and no email is sent

#### Scenario: Change applies without a restart
- **WHEN** an admin enables mail and then notification email
- **THEN** the next notification is also emailed, with no restart

### Requirement: SMS delivery follows the environment flag
A notification MUST also get an SMS delivery only when `NOTIFICATION_SMS_ENABLED` is `true`. The SMS adapter is a stub: it MUST only log the delivery, which then ends as `SENT`, and no message is sent to anyone.

#### Scenario: SMS flag on
- **WHEN** `NOTIFICATION_SMS_ENABLED` is `true` and a user is mentioned
- **THEN** the notification also has an SMS delivery, and it ends as `SENT`

#### Scenario: SMS flag unset
- **WHEN** `NOTIFICATION_SMS_ENABLED` is unset and a user is mentioned
- **THEN** the notification has no SMS delivery

### Requirement: Features do not choose channels
A feature that creates a notification MUST NOT pass channels. The set of deliveries MUST come only from the rules above.

#### Scenario: Join notification by email
- **WHEN** mail and notification email are enabled and a user joins a project through a join token
- **THEN** each project admin's notification has an in-app delivery and an email delivery

### Requirement: Redis selects the queue
When `REDIS_URL` is set, each delivery MUST be handed to the notification queue and processed with up to 3 attempts and an exponential backoff starting at 2 seconds. When `REDIS_URL` is unset, each delivery MUST be processed in the API process once, after the notification is stored, without retries.

#### Scenario: Queue with retries
- **WHEN** `REDIS_URL` is set and an email delivery fails on its first attempt
- **THEN** it is retried and ends as `SENT` if a later attempt succeeds

#### Scenario: In-process without retries
- **WHEN** `REDIS_URL` is unset and an email delivery fails
- **THEN** it ends as `FAILED` with the error recorded and is not retried

### Requirement: In-process delivery never blocks the caller
In-process delivery MUST NOT delay or fail the operation that created the notification. A delivery that fails MUST be recorded as `FAILED` with its error and MUST NOT raise an error to that operation.

#### Scenario: SMTP is down
- **WHEN** `REDIS_URL` is unset, mail is enabled but the SMTP server is unreachable, and a user is mentioned
- **THEN** the message is created, the in-app delivery is `SENT`, and the email delivery is `FAILED`

### Requirement: A queue failure does not fail the feature
When the queue rejects a delivery, the notification and its stored deliveries MUST remain and the operation that created it MUST still succeed.

#### Scenario: Queue rejects the job
- **WHEN** `REDIS_URL` is set, the queue rejects the job, and a user joins a project
- **THEN** the membership exists and the join response succeeds
