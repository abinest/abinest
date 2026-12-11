# Spec Delta

## MODIFIED Requirements

### Requirement: Page can filter by installation
The page MUST offer the filters All, Installed and Available, defaulting to All. Installed MUST show entries whose `install` is not null; Available MUST show entries whose `install` is null and whose `registry` is not null. The page MUST also offer a text search that keeps entries whose id, `listing.name` or `listing.description` contains the typed text, ignoring case, combined with the active filter. Filtering MUST happen in the panel without a request.

#### Scenario: Installed filter
- **WHEN** the admin selects Installed
- **THEN** only entries with an installed copy are shown

#### Scenario: Search combines with the filter
- **WHEN** the admin selects Available and types `hel`
- **THEN** only not-installed registry entries whose id, name or description contains `hel` are shown

#### Scenario: Search by description
- **WHEN** the admin types `vote` and an entry's description contains `Vote`
- **THEN** that entry is shown even though its id does not contain `vote`

## ADDED Requirements

### Requirement: Entries show listing information
Each entry MUST show `listing.name` as its title, or the plugin id when the name is null, and MUST keep the plugin id visible. It MUST show `listing.description` and the category label when present. It MUST show a letter avatar taken from the title.

#### Scenario: Registry plugin before installation
- **WHEN** an available entry has name `Polls`, description `Vote in rooms` and category `communication`
- **THEN** the entry shows the avatar letter `P`, `Polls`, `poll-plugin`, the description and the Communication label

#### Scenario: Entry without listing information
- **WHEN** all listing fields of `hello-plugin` are null
- **THEN** the entry shows `hello-plugin` as its title with the letter `H`, no description or category label, and its Install action

### Requirement: Page can filter by category
The page MUST offer a category filter that combines with the installation filter and the search. Its choices MUST be All categories, which is the default, and only those categories that at least one listed plugin belongs to, in the order of the fixed list. When the selected category has no plugin after the list is re-read, the filter MUST return to All categories.

#### Scenario: Only used categories are offered
- **WHEN** the listed plugins are in `communication` and `other` only
- **THEN** the filter offers All categories, Communication and Other

#### Scenario: Unknown category
- **WHEN** an entry has `listing.category` `security`
- **THEN** it is labelled Other and the Other filter shows it

#### Scenario: Entry without a category
- **WHEN** the admin selects Communication and an entry has `listing.category` null
- **THEN** that entry is hidden

#### Scenario: No categories at all
- **WHEN** no listed plugin has a category
- **THEN** the page shows no category filter

### Requirement: Category labels follow the locale
Every category of the fixed list MUST have a label in the English and the Turkish locale, and the page MUST show the label of the active locale.

#### Scenario: Turkish locale
- **WHEN** the active locale is Turkish and an entry is in `communication`
- **THEN** the entry shows the Turkish label for Communication
