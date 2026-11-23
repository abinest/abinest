# Spec Delta

## Purpose

Lets a panel plugin ship its own translations, have them follow the panel's active locale, and use translation keys for every string the host draws on the plugin's behalf.

## ADDED Requirements

### Requirement: Panel plugins register locale catalogs
During `setup` a panel plugin MAY register locale catalogs once. The catalogs MUST include `en`. Each catalog MUST be a nested object whose leaf values are strings. Catalogs for locales the panel does not support MUST be ignored. A second registration, a missing `en`, or a non-string leaf MUST discard all of that plugin's registrations.

#### Scenario: Catalogs are committed
- **WHEN** plugin `poll` registers `en` and `tr` catalogs during `setup`
- **THEN** after `setup` settles both catalogs are available for translation

#### Scenario: Missing en fails setup
- **WHEN** a plugin registers only a `tr` catalog
- **THEN** none of that plugin's registrations are kept

#### Scenario: Unsupported locale is ignored
- **WHEN** a plugin registers `en` and `de` catalogs and the panel supports `en` and `tr`
- **THEN** the `en` catalog is used and `de` is ignored without failing `setup`

### Requirement: Plugin keys live in a plugin namespace
The host MUST make each plugin's catalog keys available only under `plugins.<pluginId>`. A plugin catalog MUST NOT add, replace or remove host keys or another plugin's keys.

#### Scenario: Host keys are not overridden
- **WHEN** a plugin registers an `en` catalog containing key `errors.NOT_FOUND`
- **THEN** the host translation of `errors.NOT_FOUND` is unchanged

### Requirement: Declarative strings are plugin keys
Every string a plugin gives the host to draw, such as a composer action `label` and a dialog `title`, MUST be a key relative to that plugin's namespace. The host MUST translate it with the active locale, fall back to the plugin's `en` text when the active locale has no entry, and show the key itself when `en` has no entry either.

#### Scenario: Label follows the locale
- **WHEN** the panel locale is `tr` and plugin `poll` registers action label `action.create` with `tr` text `Anket oluştur`
- **THEN** the composer control's accessible name is `Anket oluştur`

#### Scenario: Missing translation falls back to en
- **WHEN** the panel locale is `tr` and the plugin's `tr` catalog has no `action.create` while `en` has `Create poll`
- **THEN** the control's accessible name is `Create poll`

### Requirement: Plugin components translate through the SDK
A component mounted by the host for a plugin, and its descendants, MUST be able to obtain a translate function and the active locale through the panel SDK. The translate function MUST resolve keys in that plugin's namespace with the same fallback as declarative strings and MUST accept named interpolation values. Both MUST update reactively when the panel locale changes.

#### Scenario: Component text follows a locale switch
- **WHEN** a plugin component shows `t("card.vote")` and the user switches the panel locale from `en` to `tr`
- **THEN** the component shows the `tr` text without a reload

#### Scenario: Two plugins resolve their own keys
- **WHEN** plugins `poll` and `hello` both translate key `title`
- **THEN** each component receives its own plugin's text
