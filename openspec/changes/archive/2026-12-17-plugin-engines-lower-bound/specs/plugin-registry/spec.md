## MODIFIED Requirements

### Requirement: Release compatibility is computed by the host
A release MUST be `compatible` exactly when the host launch check would accept its manifest `engines` against the host's core and SDK versions, by the same engines range lower-bound rule and minimum supported version. The registry's own data MUST NOT decide compatibility.

#### Scenario: Compatible release
- **WHEN** the host core and SDK versions are `0.3.0` and a release declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Incompatible release
- **WHEN** the host core version is `0.3.0` and a release declares `engines.core` `">=99.0.0"`
- **THEN** that release is listed with `compatible` false

#### Scenario: Release below the minimum supported version
- **WHEN** the host core and SDK versions are `0.3.0` and a release declares `engines.core` `"^0.1.0"`
- **THEN** that release is listed with `compatible` false

#### Scenario: Host reporting 0.0.0 has no exception
- **WHEN** the host core and SDK versions are `0.0.0` and a release declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** that release is listed with `compatible` false
