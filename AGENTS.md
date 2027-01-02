# Agent Coding Guidelines

## Commands

- `bun install --frozen-lockfile` – install dependencies with Bun 1.5.0
- `bun run dev` – dev mode on `PORT` from `.env`, or the next free port (see `Hosted at` in its output), this is usually already running, avoid to run it yourself.
- `bun run check` – Drizzle, ESLint, TypeScript, Prettier, and strict OpenPencil checks (run before commits)
- `bun run test` – run Bun tests with `tests/setup.ts` preloaded
- `bun run test tests/tournament.test.ts` – run a specific test file
- `bun run test --coverage` – run all tests and fail when any loaded file has less than 90% line or function coverage (`coverageThreshold` in `bunfig.toml`)
- `bun run test:external` – run the external tests against the real third-party sites
- `bun run build` – build frontend + backend
- `bun run db:gen` – generate Drizzle migration after schema changes
- `bun run design lint` – run strict OpenPencil lint on `design/chugmania.fig`. Warnings and errors fail the check.
- `bun run design list | render <screen>... | edit <script.js>` – list, render, and edit the screens in `design/chugmania.fig`; see the `ui-preview` skill
- `bun run screenshot <route>...` – phone and desktop screenshots of the running dev app; see the `ui-preview` skill

## Branches and Releases

- Open every PR against `develop` and squash it. Nothing deploys from `develop`.
- A release is a PR from `develop` to `main`, merged with a merge commit. Never squash it: the branches would diverge and its PRs would be missing from the release notes.
- Every push to `main` publishes and deploys. See [Releases](README.md#releases).

## Testing in Development Mode

- Before starting the app, check whether it is already running (for example `curl -s localhost:$PORT`, with `PORT` from `.env`) and use that instance. Start a new one only when nothing is listening.
- Production (chugmania.no) runs on `localhost:6996`, the fallback when `PORT` is unset. Never use it for testing: do not connect to it, log in, or proxy to it. Use the randomly generated `PORT` from `.env` instead.
- The development database always contains realistic test data. Use it as the base for testing, and add, change, or remove records as a scenario needs instead of seeding a fresh database.
- When `NODE_ENV` is not `production`, server startup creates the admin `admin@chugmania.dev` with password `chugmania` if it does not exist. Use it to log in and test the running app, including `/admin`.
- A `Development` label above the `+` button confirms you are on a development build.

## UI Changes

`design/chugmania.fig` is the source of truth for how the app should look. Always use both the [shadcn skill](.agents/skills/shadcn/SKILL.md) and the [UI preview skill](.agents/skills/ui-preview/SKILL.md) for all UI work, including design, implementation, refactoring and review.

- **Use shadcn/ui for every component.** Start with `bunx --bun shadcn@latest info --json`. Check installed components and search `@shadcn` before writing UI. Use the official components and their documented composition patterns. Add missing components with the CLI and review the diff before replacing existing files.
- **Create custom components only when shadcn/ui has no equivalent.** Compose them from shadcn primitives wherever possible. Follow the same props, variants, `className`, `data-slot`, accessibility and keyboard conventions.
- **Keep `frontend/components/ui/` identical to the shadcn CLI output.** Never hand-edit these files. Compose app behavior, routing and localization outside this directory. Check a registry refresh with `bunx --bun shadcn@latest add <components> --dry-run`.
- **Theme through shadcn defaults first.** Define light and dark tokens in `:root` and `.dark`, then map them with Tailwind's `@theme inline` in `frontend/index.css`. Keep layout at the call site. Add external CSS in `frontend/styles/` only for differences required by the design. Verify both themes at desktop, tablet and phone widths.
- **Check for shadcn/ui updates before use.** Look for `shadcn-ui.fig` and `shadcn-ui.library.json` in `design/libraries.local/`. Compare the JSON’s `manifest.revisionId` with the latest published revision of the [OpenPencil shadcn/ui library](https://cloud.openpencil.dev/community/1e67be52-7142-4585-acdb-f7a4abc8739b). If either file is missing or the library is outdated, download both files from the latest revision before using them. Keep these reference files local.
- **Base the site design on shadcn/ui.** Reuse the themed components and `shadcn/ui` variables in `design/chugmania.fig`. Adapt missing controls from the updated library to Chugmania’s dark surfaces, red accent, typography, spacing, and interaction states. Keep those customizations intact when refreshing the library.
- **Design first.** Update the design file and show its renders in chat. For implementation requests, proceed directly to coding unless the user asks to review the design first. Never build mockups in the app.
- **Then build it.** Match the design. Show screenshots of the running dev app in chat and on the PR, because a design render does not prove that the code works.
- **Keep them aligned.** When a PR changes layout, components, or styles, update the design file in the same PR. Skip it for small text changes and for fixes that bring the app back to the design.
- **Edit it only with `bun run design edit`**, on one branch at a time. Git cannot merge two versions of the file.
- **Use made-up data only.** The repository is public, so never put real names, emails, or addresses in the file.
- Show only the result after the change, never before images.

## Writing Tests

- Emulate what a real client does: log in, send the same requests as the app, and check what players then see. Do not write tests for individual functions.
- Do not render the frontend. Check what a page shows by passing broadcast data to the shared `common/` functions the page uses, as in the race night scenario in [tests/session.test.ts](tests/session.test.ts).
- Place scenarios in `tests/<feature>.test.ts` using `bun:test` and `node:assert/strict`.
- Cover the main success path, plus the permission rules and failures that would corrupt data or expose private data. Follow the limits in Test Suite Size.
- Use registered request handlers or public HTTP routes for every action, including setup. The only exceptions are the startup calls `server.ts` makes, such as `ensureDevAdmin`. Reuse [tests/utils.ts](tests/utils.ts) and [tests/http.ts](tests/http.ts). Use `importRows` for bulk or historical data and states the feature handler cannot create.
- [tests/setup.ts](tests/setup.ts) configures in-memory SQLite, broadcast mocks and teardown. Keep direct database access there. Exercise real authentication and business logic.
- Await each mutation. Check successful responses with `assertResponse`, failures with `assert.rejects`, and visible state through responses or broadcasts.
- Use `latest` for shared events as in [tests/active-entry.test.ts](tests/active-entry.test.ts) and `listen` for role-specific events as in [tests/api-token.test.ts](tests/api-token.test.ts).
- Call `startMinimaps` before creating tracks for minimap tests. Use [tests/downloads.ts](tests/downloads.ts) for outbound fetch mocks. Keep live requests in `tests/external/`.
- Keep dependent steps together and feature-specific helpers local. Bun isolates files, so give scenarios within a file distinct names and IDs.
- Run `bun run test --coverage` and `bun run check` before committing test or behavior changes.

## Test Suite Size

The suite once grew to 8,887 lines because almost every PR added tests, and had to be cut by more than half. Keep it small:

- Start from no new tests. Refactors, UI, copy, styling, and dependency changes need none.
- When behavior changes, first update or extend the existing scenario that already sets up that state. Add a new `test()` only when no existing scenario can reach the behavior.
- Limit a PR to one new `test()` and 50 net added lines under `tests/`, excluding `tests/external/`. A new entity or page with its own handlers may add up to three `test()` calls and 150 net lines. Go over only when coverage would still fail, or a permission rule or data-loss risk would stay uncovered. Add the minimum, and state the added lines and the reason in the PR description.
- Add a new test file only for a new entity or page with its own handlers, never for a single bug or PR.
- For a bug fix, add an assertion to the closest scenario. Skip it when the bug is cosmetic or unlikely to return.
- Do not test the same rule twice, every invalid input, fixed UI text, log output, or behavior the type checker or a library already guarantees.
- When a change makes a test obsolete or redundant, delete or merge it in the same PR.
- Coverage of 90% per file is a minimum, not a goal. While `bun run test --coverage` passes, never add tests to raise it.
- When a file falls below 90%, delete its unused code first. Then extend the user flow that reaches the missing code, with as few test lines as possible. Every added step must change something the test asserts. Never call an internal function only to cover it.
- Never lower the threshold or ignore more files. Only `tests/` and the UI texts in `common/locale/` are ignored.
- Reviewers: do not ask for more tests unless a main path, permission rule, or data-loss risk is uncovered. Flag tests that break these limits.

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
- Imports: use relative paths `@common/*` for shared code
- Error handling: use `Result<T>` pattern from `common/utils/try-catch.ts` with `{ data, error }` structure
- No comments unless required; code should be self-documenting

## Implementation Rules

- Match existing patterns before introducing new ones
- Implement the simplest solution; avoid unnecessary abstractions
- Follow the shadcn/ui and styling rules in UI Changes.
- Use `date-fns` for Calendar component internals, but prefer `luxon` for general date formatting/manipulation in the app
- After schema changes, run `bun run db:gen` to generate Drizzle migrations
- Put database access in `backend/database/sources/<entity>.source.ts` (for example `SessionSource`). Managers call source methods and contain no Drizzle queries. Some managers still query the database directly; move those queries into the source when you change them
- When adding new database tables, include them in the CSV import/export functionality by updating `csvTables` in `common/models/importCsv.ts` and reviewing `excludeColumns` in `backend/src/managers/admin.manager.ts`. Exception: `webhookCaptures` and `webhookEvents` are backend-private and must remain excluded from client CSV import/export, along with result capture links; preserve this history through SQLite database backups

## Reactive Contract

- Treat the backend as reactive-first: every create/update/delete for tracks, users, lap times, sessions, and session signups must emit Socket.IO change events using the same DTOs as request responses.
- When adding endpoints, expose a shared fetch helper so the payload used for `emit` matches the payload returned via explicit fetch.
- Frontend listeners should refresh state through the same data-loading path they use on initial load.
- Surface change notifications via the shared toast framework; keep toasts reusable for future features like achievements and status alerts.
- Unexpected updates must still notify users; keep emissions role-aware so clients only receive data they can view.

## Project Structure

- `backend/`: Express + Socket.IO server, managers in `src/managers/`, database in `database/`
- `frontend/`: React + Vite, components in `app/components/`, pages in `app/pages/`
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
