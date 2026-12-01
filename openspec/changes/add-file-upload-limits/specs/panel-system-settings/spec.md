# Spec Delta

## ADDED Requirements

### Requirement: The Files tab edits the upload limits
The Files tab MUST edit the maximum file size in MiB, from 1 to 50, the allowed file types and the maximum attachments per message. Both optional limits MUST offer an explicit unlimited choice that is selected while the stored value is `null`: all file types, and no attachment limit.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Files tab on a fresh install
- **THEN** the size is 10, all file types and no attachment limit are selected, and Save is disabled

#### Scenario: Size above the ceiling
- **WHEN** an admin enters a size of 60
- **THEN** the panel cannot send that value and shows the maximum of 50

#### Scenario: Back to all types
- **WHEN** a list is stored and an admin selects all file types and saves
- **THEN** the panel sends `{ "allowedExtensions": null }`

### Requirement: The admin writes the extension list
When the admin limits file types, the panel MUST let them add and remove extensions. It MUST lowercase each entry, strip a leading dot and ignore a duplicate. It MUST reject an entry the contract does not accept, and MUST block saving an empty list.

#### Scenario: Entry is normalized
- **WHEN** an admin adds `.HEIC`
- **THEN** the list shows `heic`

#### Scenario: Empty list
- **WHEN** an admin limits file types and adds no extension
- **THEN** Save is blocked and the panel says that at least one extension is needed

### Requirement: The Files tab states what the allowlist does not do
The file types section MUST say that the list is matched against file names and does not inspect content. While all file types are allowed, it MUST say that people can upload any file, including programs.

#### Scenario: All types allowed
- **WHEN** all file types are selected
- **THEN** the section shows that any file, including programs, can be uploaded

## MODIFIED Requirements

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Email, Notifications, Files, Plugins, and About. General MUST hold the `general`, `auth`, `updates`, `calls`, and `diagnostics` groups; Email `mail`; Notifications `notifications`; Files `files`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected
