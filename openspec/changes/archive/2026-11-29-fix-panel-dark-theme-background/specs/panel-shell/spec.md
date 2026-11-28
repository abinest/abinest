# Spec Delta

## ADDED Requirements

### Requirement: The page behind the panel follows the active theme
The document body MUST use the active component theme's background color on every screen, so areas outside the layouts, including those a mobile browser tints from the page, match the panel. The document root MUST NOT take a background from a component's styles. The document MUST declare the active theme as its color scheme. All three MUST update when the theme changes, without a reload.

#### Scenario: Dark theme
- **WHEN** the panel renders in the dark appearance
- **THEN** the body uses the default dark theme background, the document root has no background of its own, and the document color scheme is dark

#### Scenario: Light theme
- **WHEN** the panel renders in the light appearance
- **THEN** the body uses the default light theme background and the document color scheme is light

#### Scenario: Theme change
- **WHEN** a user switches the theme while the panel is open
- **THEN** the body background and the document color scheme change to the new theme without a reload

#### Scenario: Presence dot on screen
- **WHEN** a screen that shows a presence dot renders in the dark appearance
- **THEN** the dot's color applies to the dot only and to no other element
