# Spec Delta

## ADDED Requirements

### Requirement: The Access tab edits the access settings
The Access tab MUST edit the registration mode (open, invitation only, closed), the allowed email domains, who can create projects (every user, admins only) and the longest join link duration. The domain list MUST offer an explicit all domains choice that is selected while the stored value is `null`. Each option MUST have a translated plain-language name.

#### Scenario: Defaults shown
- **WHEN** an admin opens the Access tab on a fresh install
- **THEN** open registration, all domains, every user and unlimited are selected, and Save is disabled

#### Scenario: Back to all domains
- **WHEN** a domain list is stored and an admin selects all domains and saves
- **THEN** the panel sends `{ "allowedEmailDomains": null }`

### Requirement: The admin writes the domain list
When the admin limits email domains, the panel MUST let them add and remove domains. It MUST trim and lowercase each entry, strip a leading `@` and ignore a duplicate. It MUST reject an entry the contract does not accept, and MUST block saving an empty list.

#### Scenario: Entry is normalized
- **WHEN** an admin adds ` @ACME.com`
- **THEN** the list shows `acme.com`

#### Scenario: Empty list
- **WHEN** an admin limits email domains and adds no domain
- **THEN** Save is blocked and the panel says that at least one domain is needed

### Requirement: The Access tab states what each setting does not do
The registration section MUST say that invitation only lets anyone with an active join link register, and that every project admin can create such links. It MUST say that closed still lets existing users join projects. The domain section MUST say that email addresses are not verified, so the list does not prove that a person owns the address. The join link section MUST say that the limit also ends older links.

#### Scenario: Invitation explained
- **WHEN** an admin selects invitation only
- **THEN** the section says that every project admin can create links that let new people register

#### Scenario: Domain limits explained
- **WHEN** an admin opens the Access tab
- **THEN** the domain section says that email addresses are not verified

## MODIFIED Requirements

### Requirement: Page is organized in tabs
The page MUST show the tabs General, Access, Email, Notifications, Files, Plugins, and About. General MUST hold the `general`, `auth`, `updates`, `calls`, and `diagnostics` groups; Access `access`; Email `mail`; Notifications `notifications`; Files `files`; Plugins `plugins`. Each group MUST be introduced by a section title and a short explanation. The selected tab MUST be reflected in the URL so that a reload keeps it.

#### Scenario: Reload keeps tab
- **WHEN** an admin selects the Email tab and reloads the page
- **THEN** the Email tab is selected

#### Scenario: Access tab
- **WHEN** an admin selects the Access tab
- **THEN** the tab shows the `access` group with one Save action
