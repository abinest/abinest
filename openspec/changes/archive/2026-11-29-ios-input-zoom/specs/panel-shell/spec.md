# Spec Delta

## ADDED Requirements

### Requirement: Viewport scale is limited on iOS only
On iOS, the panel MUST add `maximum-scale=1` to the viewport meta tag at startup, before any screen renders, and MUST keep the tag's other values. A device is iOS when its user agent names iPhone, iPad or iPod, or names Macintosh and it reports more than one touch point. On every other device the panel MUST leave the tag unchanged. The panel MUST NOT change font sizes for this.

#### Scenario: iPhone
- **WHEN** the panel starts with an iPhone user agent
- **THEN** the viewport tag keeps its original values and also contains `maximum-scale=1`

#### Scenario: iPad or iPod user agent
- **WHEN** the panel starts with a user agent that names iPad or iPod
- **THEN** the viewport tag contains `maximum-scale=1`

#### Scenario: iPad that identifies as Mac
- **WHEN** the panel starts with a Macintosh user agent on a device that reports more than one touch point
- **THEN** the viewport tag contains `maximum-scale=1`

#### Scenario: Desktop Mac
- **WHEN** the panel starts with a Macintosh user agent on a device that reports at most one touch point
- **THEN** the viewport tag is unchanged

#### Scenario: Android
- **WHEN** the panel starts with an Android user agent on a touch device
- **THEN** the viewport tag is unchanged

#### Scenario: Other desktop
- **WHEN** the panel starts with a Windows or Linux desktop user agent
- **THEN** the viewport tag is unchanged

#### Scenario: Focusing a field on iOS
- **WHEN** a user on iOS focuses a text input or the message editor
- **THEN** the page does not zoom

#### Scenario: Pinch zoom in iOS Safari
- **WHEN** a user pinches to zoom the panel in Safari on iOS
- **THEN** the page zooms
