# Spec Delta

## MODIFIED Requirements

### Requirement: Room results and authorization

The rooms section SHALL return `ANNOUNCEMENT`, `CHAT`, `GROUP`, and `PLUGIN` rooms whose name fuzzy-matches the query via PostgreSQL trigram similarity, but ONLY rooms the caller can currently read under the same visibility rules as the rooms module (including readable archived workspace rooms and readable hidden group rooms). `PRIVATE` rooms SHALL NOT appear in `rooms.items`. A `PLUGIN` room hidden under the `plugin-rooms` visibility rule SHALL NOT appear. Results SHALL be ordered by relevance with a deterministic tie-breaker. Each item SHALL include `id`, `name`, `kind`, `archivedAt` (`null` when the room is not archived), and `plugin` (`{ id, type }` for a `PLUGIN` room, otherwise `null`). Search SHALL NOT create, archive, restore, hide, or unhide a room.

#### Scenario: Readable named room match

- **WHEN** an authenticated user searches and a readable `ANNOUNCEMENT`, `CHAT`, or `GROUP` room name trigram-matches the query
- **THEN** that room appears in `rooms.items` with `id`, `name`, `kind`, `archivedAt`, and `plugin` null

#### Scenario: Visible plugin room match

- **WHEN** a project member searches `road` and that project has a room `Roadmap` of enabled `board-plugin`
- **THEN** that room appears in `rooms.items` with kind `PLUGIN` and `plugin` `{ id: "board-plugin", type: "board" }`

#### Scenario: Hidden plugin room excluded

- **WHEN** the same search runs after `board-plugin` is disabled
- **THEN** `Roadmap` does not appear in `rooms.items`

#### Scenario: Private rooms excluded from rooms

- **WHEN** the caller has a readable `PRIVATE` room whose stored name or peer would match the query
- **THEN** that room does not appear in `rooms.items`

#### Scenario: Inaccessible rooms excluded

- **WHEN** a matching room exists that the caller cannot currently read
- **THEN** that room does not appear in `rooms.items`

#### Scenario: Archived or hidden readable rooms included

- **WHEN** a matching archived workspace room or hidden group room is still readable under current room-access rules
- **THEN** that room may appear in `rooms.items` with its current `archivedAt`

#### Scenario: Room search has no write side effects

- **WHEN** a valid search returns archived or hidden matching rooms
- **THEN** no room archive, hidden, or participant state is changed
