# Chugmania

Chugmania is a full-stack Trackmania Turbo companion for logging lap times, sharing leaderboards, planning meetups, and coordinating local sessions. The backend (Express + Socket.IO + Drizzle/SQLite) and the frontend (React + Vite) are bundled together and run via a single Vite Express server.

## Features

- Record lap times with optional session/context metadata and real-time Socket.IO updates
- Browse aggregated leaderboards, player profiles, and track stats from the shared SQLite database
- Plan meetups through the sessions module, including calendar exports and attendance tracking
- Soft-delete sessions with cascading deletion of signups (admin/moderator only)
- Centralized date formatting with Norwegian localization and relative dates
- Bulk-import users, tracks, and lap times through CSV uploads for quick seeding

## Tech Stack

- **Backend:** Bun, Express 5, Socket.IO, Drizzle ORM (SQLite)
- **Frontend:** React 19, Vite, Tailwind Merge utilities, Lucide icons, shadcn/ui components (Calendar, Popover, etc.)
- **Tooling:** TypeScript (strict), Bun bundling, Prettier with organize-imports and Tailwind plugins

## Getting Started

1. Install Bun 1.5.0 and run `bun install --frozen-lockfile`.
2. Copy `.env.example` to `.env` and populate required secrets (see **Configuration**).
3. Launch the dev server via `bun run dev`; visit the URL printed in the terminal for the app and API.
4. The first boot creates `data/db.sqlite`. Commit no database files—Drizzle migrations handle schema.
5. In development (`NODE_ENV` is not `production`), startup creates a test admin if it does not exist. Log in with email `admin@chugmania.dev` and password `chugmania`. The app shows a `Development` label above the `+` button.
6. In production there are no default login credentials. On a fresh database, the login page shows only `Registrer`; the first registered user gets the `admin` role. Additional users can be created or imported from `/admin`.

## Scripts

| Command                         | Description                                               |
| ------------------------------- | --------------------------------------------------------- |
| `bun run dev`                   | Boot backend + frontend with hot reload on `PORT`.        |
| `bun run build`                 | Produce production bundles in `dist/` and `dist/server/`. |
| `bun run build:frontend`        | Build the Vite client only.                               |
| `bun run build:backend`         | Bundle the Express server via Bun.                        |
| `bun run start`                 | Apply migrations then serve the built app.                |
| `bun run check`                 | Run code, migration, formatting, and design checks.       |
| `bun run design lint`           | Fail on strict OpenPencil warnings or errors.             |
| `bun run db:gen`                | Emit SQL migrations after schema edits.                   |
| `bun run db:push` / `db:studio` | Push schema OR open the Drizzle Studio UI.                |

### Testing

Run the backend suite with `bun run test`, or pass a file such as `bun run test tests/tournament.test.ts`. With `--coverage`, the run fails when any loaded file has less than 90% of its lines or functions covered, and pull requests must pass it. To produce an LCOV report, run `bun run test --coverage --coverage-reporter=lcov`.

## Project Layout

```
backend/    Express server, Socket.IO, database layer, managers
common/     Shared TypeScript models and utilities (date formatting, validation)
frontend/   React app components, pages, contexts, and styling
data/       Local SQLite database (created automatically, ignored by Git)
```

Key backend flows live under `backend/src/managers/`, while shared DTOs reside in `common/models/`. Frontend routes sit in `frontend/app/pages/` and reuse components from `frontend/components/`. Date formatting utilities are centralized in `common/utils/date.ts` with Norwegian localization and relative date display.

## CSV Import/Export

Admins can visit `/admin` to upload and download CSV files for public application tables. Each upload reports created and updated row counts. Use SQLite backups to preserve API token records, webhook captures, raw events, and links between results and captures. CSV import and export exclude all four.

## Sessions Module

The `/sessions` route shows upcoming and past events. Authorized users may create, edit, or delete sessions with optional locations and descriptions. Attendees can RSVP; the ICS feed at `/api/sessions/calendar.ics` requires a personal API token in `?token=`. The "Abonner på kalender" button creates or reuses the user's `calendar` token and opens the subscription URL. Individual invites can be downloaded per session. Session deletion is soft-delete (retained for audit), cascading to all signups, and only available to admin/moderator roles.

## Configuration

- `SECRET` (required): JWT signing key; use a strong random value.
- `PORT` (optional): Server port. Defaults to `6996`; Codex worktrees generate a random `69xx` port.
- `ORIGIN` (required in production): Allowed frontend origin for CORS.
- `TOKEN_EXPIRY_H` (optional): Override default 1-hour auth token expiry.
- API tokens: users manage personal tokens on `/tokens` (max 10 active for non-admins). Tokens are signed with `SECRET`, so changing it invalidates every API token as well as every session. API tokens work only on HTTP `/api/*` routes, never as a Socket.IO session.
- `ALLOW_SIGNUPS` (optional): Set to `true` in the server's runtime environment to enable the public `Registrer` button on the login page. It defaults to disabled. Recreate the container with the new environment to apply a change.
- `GITHUB_REPOSITORY` (optional): The GitHub repository, as `owner/name`, that the app links to and checks for new releases. Defaults to `kalleruud/chugmania`. Forks that publish their own releases should set it.
- `.env.example` also exposes `SECRET` for local defaults—never commit secrets.

## Docker

- Build: `docker build -t chugmania .`
- Run: `docker run -p 6996:6996 -v ./data:/app/data --env-file .env chugmania`
- The entrypoint executes `bun run start`, so migrations apply automatically before serving.
- Mount `/app/data` as a volume to persist the SQLite database across restarts. For a bind mount, give UID and GID 65534 (`nobody:nogroup`) write access to the host directory and all SQLite files.

## Releases

Merge a PR from `develop` to `main` with a merge commit. The publish workflow then:

1. Builds the image and pushes it to Docker Hub as `latest` and as its version. The version is the workflow's run number, such as `v65`.
2. Tags the commit and creates a GitHub Release that lists the merged PRs. The app links to it at the bottom of every page once you are logged in.

Below the version, the app asks you to reload when the server runs another version than the page. Admins who open the app also see a warning when the server is behind the latest GitHub Release, for example because Watchtower has stopped.

[Watchtower](https://watchtower.nickfedor.com) 1.26 or newer deploys the new `latest`. Set `WATCHTOWER_CONTAINER_SCHEDULES=true` on Watchtower and give the Chugmania container this label to check every minute:

```
com.centurylinklabs.watchtower.schedule=@every 1m
```

Nothing rolls back automatically once the app has started, because the new version may have migrated the database. When a release is bad:

- Release a fix. If the app has stopped or keeps restarting, also pull `latest` and recreate the container yourself, because Watchtower ignores such containers.
- To go back, set the image to an earlier version. Do this only if `drizzle/` did not change between the two versions. Otherwise, also restore a database backup from before the release.

Never re-run an old publish run. It moves `latest` back to old code, which Watchtower then deploys. Run the workflow again on `main` instead.

## Contributing

Follow the coding conventions from `AGENTS.md`: Prettier formatting (2 spaces, single quotes, no semicolons), organize imports, explicit TypeScript types, and the shared `Result<T>` error-handling pattern. Reuse existing components and respect the Formula 1-inspired Tailwind design system to keep UI consistent.

## Trackmania webhook results

When upgrading from the shared webhook secret, finish active games and let the plugin deliver pending events before deploying. Existing captures have no recorded owner, so the server rejects further events and retries for those games with `403`. After the upgrade, configure the plugin with a personal key before starting a new game. Calendar subscribers must subscribe again.

Finish active games before deploying the Duell broadcast: a skip or checkpoint time saved by an older version can count as a manual edit, so a later finish would not replace it and the wrong player could win. Reload open edit windows after deploying, because older ones send every field and can save an outdated time.

Create a personal API token on `/tokens` and configure the plugin endpoint as `https://<your-host>/api/webhook` with that token as its bearer token (`Authorization: Bearer <token>`). Requests without a valid token are rejected with `401`, and each new capture records the token's owner. Captures attach to the latest session that started today or yesterday (Europe/Oslo). Raw events and capture metadata stay private to the backend. Planned result assignments are stored separately and excluded from CSV import and export.

When a capture starts on a known map, it latches onto the session's active (**Nå**) entry if that entry is planned, has no capture yet, is on the same track, and fits the player count: a lap for one player, a match for two. Capture slot 0 is player 1 and slot 1 is player 2. The entry keeps its players and links, shows live timing, and completes automatically once no events are missing and either every player has finished or the end event arrives. Players without a finish are recorded as DNF, and the faster finisher wins a match (no winner on a tie). If the capture ends without any driving, for example after only skips, the entry goes back to planned and its times are cleared, also corrected ones. If completion is rejected, for example by tournament rules, the entry becomes a draft for manual resolution. Setting the entry back to planned releases the capture.

Any other capture, such as one on a different track or one whose timing arrives before its start, uses the draft flow. Drafts are edited and deleted like any other entry, and timing from later events only replaces fields that have not been edited by hand. A capture keeps its owner reference, so the recycle bin prevents permanent deletion of that account while captures reference it. Merging accounts transfers capture ownership to the retained player.

When you edit a match with a capture by hand:

- A player's first finish fills their time unless you typed one, also after you completed or cancelled the match. The status and the winner stay as you set them. Versions before the Duell broadcast did not save such late finishes.
- Completing the match saves no time for a player who never finished. A time you typed is kept, unless it equals another time recorded for that player, such as a checkpoint. A finish you cleared stays cleared.
- To reopen a completed match, remove the winner and set it to draft or in progress in the same save. It then takes the finishes that are still to come. Setting it to planned releases the capture instead, and that is the only way back for a tournament match.

Open the full-screen Duell broadcast for a match by clicking the match (`/broadcast/<match id>`). It follows the capture live, stops the clock at the first finish, and leaves the official result to the settlement above. If an event arrives late, the clock or the winner shown can change when it does. Edit the match with the pencil in the broadcast.
