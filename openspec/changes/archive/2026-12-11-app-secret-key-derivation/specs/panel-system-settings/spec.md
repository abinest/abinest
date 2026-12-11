# Spec Delta

## MODIFIED Requirements

### Requirement: Secret fields never show their value
Secret inputs MUST show their state (not set, set, or needs to be entered again) and MUST NOT be prefilled. Leaving a secret input empty MUST keep the stored value. A separate Remove action MUST clear it. Secret inputs MUST always accept a new value; they MUST NOT have a disabled state for a missing encryption key.

#### Scenario: Stored password
- **WHEN** an admin opens the Email tab and a password is stored
- **THEN** the password input is empty and marked as set

#### Scenario: Unreadable password
- **WHEN** the API reports `password.state` `unreadable`
- **THEN** the input asks the admin to enter the password again

#### Scenario: Key not configured
- **WHEN** an admin opens the Email or Plugins tab on an instance that sets only the required environment variables
- **THEN** the password and registry token inputs accept a new value and show no encryption key hint
