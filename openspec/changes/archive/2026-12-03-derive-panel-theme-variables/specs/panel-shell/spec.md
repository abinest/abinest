# Spec Delta

## ADDED Requirements

### Requirement: Document theme variables mirror the active component theme
The document root MUST carry one CSS variable for each common token of the active component theme, named in kebab case (`primaryColor` as `--primary-color`, `textColor1` as `--text-color-1`), whose value equals that token. The panel MUST take these values from the component theme, not from hand-written copies. They MUST be present before the first screen renders and MUST update when the theme changes, without a reload.

#### Scenario: Light theme variables
- **WHEN** the panel renders in the light appearance
- **THEN** `--primary-color`, `--divider-color`, `--text-color-1`, `--card-color` and `--base-color` on the document root equal the default light theme's values

#### Scenario: Dark theme variables
- **WHEN** the panel renders in the dark appearance
- **THEN** `--primary-color`, `--divider-color`, `--text-color-1`, `--card-color` and `--base-color` on the document root equal the default dark theme's values

#### Scenario: Theme change updates the variables
- **WHEN** a user switches the theme while the panel is open
- **THEN** every theme variable on the document root takes the new theme's value without a reload

#### Scenario: Content outside the app root
- **WHEN** a popover, dropdown or modal renders outside the app root element
- **THEN** its styles resolve the same theme variables as content inside the app root

### Requirement: Panel styles take theme colors from document theme variables
Panel styles MUST take theme colors, radii and shadows only from the document theme variables. They MUST NOT read component-private variables of the component library, MUST NOT fall back to fixed colors, and MUST NOT mix fixed colors into theme colors. Neutral borders, fills and muted text MUST NOT be derived from the inherited text color, except where the fill tints a status tone carried by its own element. Text on a primary or error filled surface MUST use the theme's base color.

#### Scenario: No component-private variables
- **WHEN** the panel is built
- **THEN** no panel style reads a component-private `--n-*` variable and no style uses a `--primary-color-text` variable

#### Scenario: Presence dot ring follows the theme
- **WHEN** a presence dot renders in the dark appearance
- **THEN** its ring uses a dark theme surface color and no white fallback

#### Scenario: Dividers outside a card
- **WHEN** the room header or the call view renders
- **THEN** their dividers are drawn in the theme divider color

#### Scenario: Unread badge in dark mode
- **WHEN** the directory shows an unread count in the dark appearance
- **THEN** the badge uses a theme primary color and its text uses the theme base color

#### Scenario: Mention badge follows the theme
- **WHEN** the mention inbox shows a count in the dark appearance
- **THEN** the badge uses the dark theme error color and its text uses the theme base color

#### Scenario: Message field and code block lines
- **WHEN** the message field or a code block renders
- **THEN** its outline is the theme border color and its inner separators are the theme divider color

#### Scenario: Call record tint keeps its tone
- **WHEN** a call record with a status tone renders
- **THEN** its icon background is a tint of that tone

#### Scenario: Colors that do not follow the theme
- **WHEN** a code block's syntax highlighting or the dark overlay on an image attachment renders
- **THEN** it keeps its own fixed palette in both appearances
