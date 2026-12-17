## MODIFIED Requirements

### Requirement: Release compatibility is computed by the host
A release MUST be `compatible` exactly when the host launch check would accept the engines range of its manifest against the host's abinest version, by the same engines range lower-bound rule and minimum supported version. The range is `engines.abinest`, or `engines.core` in the deprecated form. The registry's own data MUST NOT decide compatibility.

#### Scenario: Compatible release
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "abinest": ">=0.3.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Compatible release with the deprecated keys
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Deprecated SDK range does not affect compatibility
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "core": "^0.2.0", "sdk": ">=99.0.0" }`
- **THEN** that release is listed with `compatible` true

#### Scenario: Incompatible release
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines.abinest` `">=99.0.0"`
- **THEN** that release is listed with `compatible` false

#### Scenario: Release below the minimum supported version
- **WHEN** the host's abinest version is `0.3.0` and a release declares `engines` `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** that release is listed with `compatible` false

#### Scenario: Release with both forms
- **WHEN** a release declares `engines` `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** that release is listed with `compatible` false

#### Scenario: Host reporting 0.0.0 has no exception
- **WHEN** the host's abinest version is `0.0.0` and a release declares `engines` `{ "abinest": "^0.2.0" }`
- **THEN** that release is listed with `compatible` false
