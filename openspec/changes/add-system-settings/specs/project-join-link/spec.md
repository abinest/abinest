# Spec Delta

## ADDED Requirements

### Requirement: A join notifies each project admin
When acceptance creates a new `MEMBER` membership, the system MUST create one notification of type `project.member_joined` for each user whose membership role on that project is `ADMIN`. The joined user MUST NOT receive that notification. Acceptance that does not create a membership MUST NOT create a notification.

#### Scenario: Admins receive a record
- **WHEN** a user joins through an active token
- **THEN** each membership admin has an in-app notification of type `project.member_joined` and the joined user has none

#### Scenario: Already a member stays quiet
- **WHEN** an existing member accepts an active token
- **THEN** no new `project.member_joined` notification is created

#### Scenario: Default install still notifies
- **WHEN** a user joins through an active token on an instance without Redis or mail
- **THEN** each membership admin has an in-app notification of type `project.member_joined`

### Requirement: A join notification identifies the project and the user
The notification's data MUST identify the project by slug and the joined user by id. Its title and body MUST be non-empty English text that includes the project name and the joined user's email.

#### Scenario: Notification content
- **WHEN** a user joins a project through an active token
- **THEN** each admin's notification data includes the project slug and the joined user's id, and its title includes the project name and the joined user's email

### Requirement: A join notification follows the delivery policy
The notification MUST be delivered as the `notification-delivery` capability defines, so it is also emailed when email delivery is enabled, and it MUST NOT use the sms channel. When the notification queue rejects the job, acceptance MUST still succeed and the new membership MUST remain.

#### Scenario: Queue failure keeps the membership
- **WHEN** a user joins through an active token and the notification queue rejects the job
- **THEN** the accept response succeeds and the membership remains

#### Scenario: Join is also emailed
- **WHEN** mail and notification email are enabled and a user joins through an active token
- **THEN** each admin's notification has an in-app delivery and an email delivery

## REMOVED Requirements

### Requirement: Join writes an in-app notification record
**Reason**: Notifications can no longer be disabled, and a join notification may now be emailed, so the clauses "notifications are enabled", "when notifications are disabled" and "MUST NOT use the email channel" no longer hold. Its closing sentence about the panel not adding an inbox is also obsolete, since the notification inbox exists.
**Migration**: See "A join notifies each project admin", "A join notification identifies the project and the user", and "A join notification follows the delivery policy".
