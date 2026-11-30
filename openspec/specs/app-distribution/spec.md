# app-distribution Specification

## Purpose

Defines how the application is packaged as a container image, how that image is published for releases and snapshots, and how the Compose file and the Swarm stack run it.

## Requirements

### Requirement: One image contains the application
The repository MUST build one application image, named `abinest`, that contains the API and the panel build. Run on its own with its required environment, it MUST serve both on port `3000`. The repository MUST NOT build a separate panel image or include an nginx configuration for the application.

#### Scenario: Single container
- **WHEN** the image is built and run with a database and the required variables
- **THEN** port `3000` answers `/` with the panel and `/api/v1` with the API

### Requirement: A release publishes the abinest image
Pushing a release tag `X.Y.Z` MUST, after the image release approval, push the application image to `ghcr.io/abinest/abinest` with the tags `X.Y.Z` and `latest`. It MUST push no other image.

#### Scenario: Approved release
- **WHEN** the image push for tag `1.2.0` is approved
- **THEN** `ghcr.io/abinest/abinest:1.2.0` and `ghcr.io/abinest/abinest:latest` are the images that run pushed

### Requirement: Snapshot images are published separately and cleaned up
A snapshot run that publishes images MUST push to `ghcr.io/abinest/abinest-snapshot`, tagged with the snapshot version and the dist-tag, and MUST NOT tag any image `latest`. The snapshot cleanup MUST delete the versions of that image package and MUST NOT delete a version of the release image package.

#### Scenario: Snapshot run
- **WHEN** a snapshot is published with images and dist-tag `snapshot`
- **THEN** `abinest-snapshot` receives the snapshot version and `snapshot` tags, and no `latest` tag

#### Scenario: Cleanup after a release
- **WHEN** the cleanup runs after a release tag
- **THEN** the versions of `abinest-snapshot` are deleted and the release images remain

### Requirement: Compose runs the application as one service
The Compose file MUST run the API and the panel as the single service `api`, from the image given by `ABINEST_IMAGE`, publishing host port `3000` to container port `3000`. It MUST NOT define a `panel` service or require a panel variable. Its `CORS_ORIGINS` default MUST be `http://localhost:3000`.

#### Scenario: Default start
- **WHEN** a self-hoster fills in the required variables and starts Compose
- **THEN** the panel opens at `http://localhost:3000` and no `panel` container runs

### Requirement: Swarm runs the application as one service
The Swarm stack MUST run the API and the panel as the single service `api`, from the image given by `ABINEST_IMAGE`, publishing port `3000`. It MUST NOT define a `panel` service or publish port `8080`.

#### Scenario: Stack inspection
- **WHEN** the Swarm stack is inspected
- **THEN** it has one application service, which publishes port `3000` only
