# Proposal

## Why

The text menu under the directory tree and the name button at the top right get ahead of the directory, which is the shell's actual navigation. The panel page also shows only a welcome and an account card. Someone who has an account should land in a room, and someone with no project should land in first-time setup.

## What Changes

- The account menu leaves the top right. It stays fixed under the directory column as an initial-letter icon. The menu opens upward and shows the email, the platform role and sign-out.
- The Panel, Projects and Users rows leave under the tree. Projects is in a pages menu. Users is in a separate admin menu for an account whose platform role is `ADMIN`. A `USER` does not see this icon.
- Language, theme, notifications and search stay in the top bar. The application name stays as a label.
- The panel route (`/`) stays and is not in the menu. If there is a visible workspace room, it goes to the first active room in directory order. If not, the setup guide stays on the panel: project, then workspace, then the first room. The guide does not look at the platform role. Project creation is open today to every signed-in account.
- Private and group rooms are not targets of this landing. An archived room is not a target while the archive button is off.
- A settings screen is not added. The database does not change.

`design.md` shows the panel landing and the bottom strip's relation to the shell with a Mermaid diagram.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `panel-directory-shell`: The user control moves from the top bar to the icon menu under the directory. The Panel, Projects and Users rows under the tree become two icon menus. The panel route goes to the first active workspace room or shows the setup guide.

## Impact

- The `apps/panel` shell: `AppTopbar`, `UserMenu`, `AppNav`, `AppDirectory`, `DashboardView`, `en` / `tr`.
- No new API. Project, workspace and room creation use the existing endpoints.
- The `panel-shell` requirements do not move: the account menu, language and theme stay visible. On a narrow screen the directory is still in the drawer.
