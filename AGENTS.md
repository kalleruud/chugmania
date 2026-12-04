# Agent Coding Guidelines

## Commands

- `bun install --frozen-lockfile` – install dependencies with Bun 1.4.4
- `bun run dev` – dev mode on `PORT` from `.env`, this is usually already running, avoid to run it yourself.
- `bun run check` – Drizzle, ESLint, TypeScript, and Prettier checks (run before commits)
- `bun run test` – run Bun tests with `tests/setup.ts` preloaded
- `bun run test tests/tournament.test.ts` – run a specific test file
- `bun run test:external` – run the external tests against the real third-party sites
- `bun run build` – build frontend + backend
- `bun run db:gen` – generate Drizzle migration after schema changes
- `bun run screenshot <route>...` – phone and desktop screenshots of the running dev app; see the `ui-preview` skill

## Testing in Development Mode

- Before starting the app, check whether it is already running (for example `curl -s localhost:$PORT`, with `PORT` from `.env`) and use that instance. Start a new one only when nothing is listening.
- Production (chugmania.no) runs on `localhost:6996`, the fallback when `PORT` is unset. Never use it for testing: do not connect to it, log in, or proxy to it. Use the randomly generated `PORT` from `.env` instead.
- The development database always contains realistic test data. Use it as the base for testing, and add, change, or remove records as a scenario needs instead of seeding a fresh database.
- When `NODE_ENV` is not `production`, server startup creates the admin `admin@chugmania.dev` with password `chugmania` if it does not exist. Use it to log in and test the running app, including `/admin`.
- A `Development` label above the `+` button confirms you are on a development build.

## UI Changes

- Whenever a request adds, changes, or mocks up UI, follow [.agents/skills/ui-preview/SKILL.md](.agents/skills/ui-preview/SKILL.md): show screenshots of the running dev app in chat, and add them to UI issues and PRs. Show only the result after the change, never before screenshots.

## Writing Tests

- Never write tests for frontend code; test backend behavior only.
- Follow [tests/tournament.test.ts](tests/tournament.test.ts); place new tests in `tests/<feature>.test.ts`.
- Use `bun:test` (`describe`, `test`, `expect`) and `node:assert/strict` for narrowing and rejected operations. Do not introduce another test framework.
- Write behavior-focused integration scenarios that call real manager request handlers and verify the returned or fetched state. Arrange data, perform the action, then assert the outcome.
- Reuse [tests/utils.ts](tests/utils.ts) for users, login, tracks, sessions, RSVPs, and `assertResponse`. Keep feature-specific helpers in the test file; share them only when another test file needs them.
- Use the migrated in-memory SQLite database from [tests/setup.ts](tests/setup.ts). Keep database and server boundary mocks there; exercise real authentication, business logic, ratings, and tournament generation.
- Group related workflows with `describe` and use `test.serial` when cases share state or build on earlier steps. Await every mutation before checking its effects.
- Give separate scenarios distinct user names and IDs because the database is shared across the run.
- Cover the meaningful success path and relevant invalid requests, permissions, or regressions. Use `assertResponse` for successful responses, `assert.rejects` for thrown failures, and verify broadcast payloads when testing reactive changes.
- Run `bun run test` and `bun run check` before committing test or behavior changes. Formatting and typechecking do not run the tests.

## External Tests

- `tests/external/` checks that the third-party sites the app depends on still behave as the code expects. These tests call the real sites, so `bun run test` skips them and they never run on PRs.
- The External workflow runs them daily and on demand. When a run fails, it opens an issue labelled `external-failure`, or comments on the open one. Close the issue once the tests pass again.
- Add one file per external system, named after it (for example `turbo.test.ts` or `track-images.test.ts`). Call the real manager handlers through the helpers in `tests/external/utils.ts` when the system feeds one.
- Pick long-lived public records, assert the exact values the app stores from them, and pass `EXTERNAL_TIMEOUT_MS` to each test.
- When a test fails, first check whether the site changed or the record was removed before changing the code.

## Code Style

- Prettier: 2 spaces, single quotes, no semicolons, trailing commas, organize imports plugin
- TypeScript strict mode: explicit types at boundaries, no implicit any
- Avoid `any`-type; use explicit types instead
- Avoid `as const` assertions; rely on type inference or explicit type annotations
- Avoid nested ternary operations; extract to helper functions or variables for readability
- Naming: `name.manager.ts` (backend), `PascalCase.tsx` (React), camelCase vars/funcs
- Imports: use `@common/*` for shared code across layers and relative paths within a domain. Frontend code can use `@/*` for frontend modules.
- Error handling: use `Result<T>` pattern from `common/utils/try-catch.ts` with `{ data, error }` structure
- No comments unless required; code should be self-documenting

## Implementation Rules

- Match existing patterns before introducing new ones
- Implement the simplest solution; avoid unnecessary abstractions
- Reuse existing components (Button, SearchableDropdown, etc.)
- Use Tailwind CSS utilities; follow Formula 1 inspired dark-mode design system
- Use `date-fns` for Calendar component internals, but prefer `luxon` for general date formatting/manipulation in the app
- After schema changes, run `bun run db:gen` to generate Drizzle migrations
- Put database access in `backend/database/sources/<entity>.source.ts` (for example `SessionSource`). Managers call source methods and contain no Drizzle queries.
- When adding new database tables, include them in the CSV import/export functionality by updating `AdminManager` in `backend/src/managers/admin.manager.ts` (add table to `TABLE_MAP` and `EXCLUDED_COL_EXPORT`). Exception: `webhookCaptures` and `webhookEvents` are backend-private and must remain excluded from client CSV import/export, along with result capture links; preserve this history through SQLite database backups

## Feature ownership

- Define the client-writable fields and runtime guard in `common/models/<domain>.ts`. Validate each field that reaches a read or write, including optional values when present, nullability, nested shapes, and enum membership. Construct writes from accepted fields. Adding a storage column must require an explicit decision before clients can write it.
- Declare the event and acknowledgement in `common/models/socket.io.ts` and register the manager handler in `backend/src/server.ts`. The manager authorizes the actor, checks business rules, coordinates dependent writes in one transaction, and publishes after commit. Managers or their domain helpers decide state transitions and recipient visibility. Sources encode those decisions in queries and writes. Split complex domains by responsibility, as tournament does for generation, tie-breaking, and visibility.
- Shared models may import schema types with `import type`. For a public entity derived from a database row, use one field list for both its TypeScript type and its runtime projection. Apply this to scalar fields of joined records too. Map nested entities through their own public projections. Hand-built summaries can construct their declared fields directly. For example, tracks select their public scalar fields in the source and attach minimap metadata in the manager. Route points inside that metadata use their own public field list.
- Put route entry points in `frontend/app/pages`. A page body embedded by another route can live beside its page as `*Content.tsx`. Put other domain UI in `frontend/components/<domain>` and UI primitives in `frontend/components/ui`. Keep form drafts local. When two components issue the same domain command, share its request construction and acknowledgement handling in a hook.
- Give each shared dataset one owner for storing and updating its state. Separate list and detail state can respond to the same invalidation. Each route waits for the datasets it renders. Only a dependency of every route behind a loading gate belongs in that gate.
- Run `bun run check` for import boundaries and handler registration. Use backend integration scenarios for runtime validation, authorization, rollback, and recipient visibility when a change affects those behaviors.

## Reactive Contract

- After commit, the manager coordinating the mutation publishes each affected dataset once, including derived data and projections that embed a changed entity. For example, editing a user can change the user shown in session signups. Build initial snapshots, explicit reads when available, and subsequent publications from the same public entity projection for that recipient. The initial socket snapshot counts as a read. Track editing illustrates the envelopes: the acknowledgement contains one track and the event carries the collection. A command can also acknowledge success alone.
- Apply pushed snapshots through the same state owner used at initial load. For an invalidation event, rerun that owner's fetch. Filter restricted data for each recipient on the server before sending it. See tournament visibility.
- Use the shared toast framework for meaningful changes another actor or a scheduled operation makes to data the user is viewing. Initial load, reconnect hydration, and identical refreshes are silent. A successful local command gives feedback once. A multi-dataset publication for one action should produce one notification.

## Project Structure

- `backend/`: Express + Socket.IO server, managers in `src/managers/`, database in `database/`
- `frontend/`: React + Vite, components in `components/`, pages in `app/pages/`
- `common/`: Shared models/utils consumed by both sides

## Issue Creation & Formatting

Write issues to the templates in `.github/ISSUE_TEMPLATE/`. When filing through `gh` or an API, the form is not applied, so build the body yourself with each field label as a `###` heading, in template order, and set the template's label.

- **Features** (`feature-request.yml`, label `enhancement`). Use this skeleton; the headings are level 3 (`###`), matching what the form produces:

  ```markdown
  ### Overview

  ### Acceptance requirements

  ### Implementation design

  ### Out of scope
  ```

- **Bugs** (`bug-report.yml`, label `bug`): written mainly by people. Agents filing a bug use the same fields and leave unknowns as "Unknown".

Feature issues describe the outcome and the design, not the work:

- **Overview**: one to three plain-language sentences a player or admin understands. No code names.
- **Acceptance requirements**: the few observable outcomes that define done, usually three to seven bullets. They say what must be true; the design says how. Edge cases, error states, and limits go in the design only; do not repeat them in acceptance requirements. Leave out project-wide rules such as "tests pass" or "follows existing patterns"; this file already requires them.
- **Implementation design**: explain in prose how the finished feature works: system behaviour, how data flows from a user action to what others see, and the rules that decide outcomes. Aim for under 400 words of prose plus tables. Describe new or changed screens in words: what appears where and what it shows. Database changes go in a table of columns; with none, say so in one sentence. Describe how the solution works, not how to build it: no steps, checklists, file paths, or function names. They go stale and mislead whoever builds the feature, who plans against the current code instead.
- **Out of scope**: only exclusions the request names; otherwise omit the section.
- Base every section on the request; do not invent scope.

Keep issues short enough to read in two minutes. Add background only when the design cannot be understood without it.

## Tools

- When needing to search docs, use `context7` tools.
- If you are unsure how to do something, use `gh_grep` to search code examples from github.
