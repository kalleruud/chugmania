---
name: ui-preview
description: Design UI in design/chugmania.fig, then show the built result as screenshots of the running dev app. Use whenever a request adds, changes, or mocks up UI (pages, components, styles, copy), and when filing an issue or PR that involves UI. Covers rendering and editing the OpenPencil design file, capturing phone and desktop screenshots, and showing both in chat, on issues, and on PRs.
---

# UI Preview

`design/chugmania.fig` shows how the app should look. The running dev app shows what is built. For implementation requests, show the design renders and continue directly to coding unless the user asks to review the design first.

The design is ahead of the app: it holds a redesign that is not fully built. When a page differs from its design, build new work to the design, but do not rebuild the rest of the page unless asked.

## Which image to show

| Situation                         | Show                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| New or changed look, or a mockup  | Design renders                                                  |
| Issue about UI that is not built  | Design renders                                                  |
| Issue about UI that exists        | App screenshots of the current state                            |
| Finished UI work, in chat and PRs | App screenshots, after you compare them with the design renders |

Show only the result after a change, never before images. Open every image yourself before you show it, and check phone and desktop for overflow, clipped text, and spacing.

Small text changes, and fixes that bring the app back to its design, need no design step.

## 1. Work with the design file

The commands run without the OpenPencil app. They always use the latest OpenPencil preview build (`nightly` on npm), print its version, and install it into the system's temporary folder when it is new. When a new build breaks something, say which version did.

```bash
bun run design list
bun run design render "Sessions (phone)" "Results popup"
bun run design edit <script.js>
```

- `render` matches part of a screen name, or an exact id from `list`. It writes images to `.screenshots/design` and prints their paths. Use `--out <dir>` for another folder.
- `edit` runs a script on the whole document, saves the file, and prints every layer it added, removed, resized, or gave new text. Read that list, and undo anything you did not intend with `git restore design/chugmania.fig` or a new edit. Restoring also drops earlier uncommitted edits.

### Write an edit script

Scripts use the Figma Plugin API. All pages and fonts are loaded, and `pages` holds the pages. Keep scripts outside the repository.

```js
const button = pages
  .find(page => page.name === 'Page components')
  .findOne(node => node.name === 'Subscribe button')
const label = Object.keys(button.componentPropertyDefinitions).find(key =>
  key.startsWith('Label#')
)
button.editComponentProperty(label, { defaultValue: 'Abonner' })
```

- Change the main component on `Components` or `Page components`, not each copy. Create a component when a new element appears more than once.
- Change a text inside an instance with `setProperties` on the instance that owns the property, not with `characters`. When the two disagree, later edits fail.
- Use auto layout, and bind colors and text sizes to the variables in the file.
- Do not use grid layouts, because `.fig` files do not keep them. Use rows, or a wrapping row.
- Update both the desktop and the phone screen.
- Use made-up names, emails, and addresses, like the ones already in the file.

### Never save it another way

OpenPencil can drop texts inside nested components when it saves. In 0.19.0 the selected menu item turned into `Hjem`, and bracket codes into `QF1`. Preview builds lose far fewer. `bun run design edit` finds and restores these values, and leaves the file unchanged if it cannot. The OpenPencil app and its other tools do not.

When someone has saved the file in the app, render the screens and check for these errors before you continue.

## 2. Build it and capture the app

Read `PORT` from `.env`. Never use `6996`; that port is production.

```bash
curl -s -o /dev/null -w '%{http_code}\n' "localhost:$(grep '^PORT=' .env | cut -d= -f2)"
```

If nothing answers, start `bun run dev` in the background and wait for `Hosted at` in its output. It uses this checkout's `data/db.sqlite` and hot-reloads code changes.

```bash
bun run screenshot <route>... [--login admin] [--wait <text>] [--viewport] [--size phone|desktop] [--theme light] [--out <dir>]
```

- It takes each route at phone (390×844) and desktop (1280×800) size and prints the file paths. Routes must be paths such as `/sessions`.
- **User:** `--login guest` (the default) only shows the login page. Use `--login admin` for the dev admin (`admin@chugmania.dev`), or `--login email:password` for another user. To see the member view, create a test user as admin in the app with a known password, and reuse it.
- **Routes:** `/`, `/sessions`, `/sessions/<id>`, `/sessions/<id>/tournament/groups/<groupId>`, `/tracks`, `/tracks/<id>`, `/users`, `/users/<id>`, `/chugs`, `/admin`. Find ids in the dev database without changing it:

  ```bash
  bun -e "import { Database } from 'bun:sqlite'; console.table(new Database('data/db.sqlite', { readonly: true }).query('select id, name, date from sessions order by date desc limit 10').all())"
  ```

- **State:** when the data doesn't show the case you need (an empty list, a long name, a tournament in progress), create or edit records through the app or the dev database, as `AGENTS.md` allows. Remove records you only added for the screenshot.
- `--wait <text>` waits until that text is visible. Use it for content that loads late.
- `--viewport` captures only the first screen instead of the whole page. Use it for long pages.

Compare each screenshot with the render of the same screen. Fix the app where it differs, or update the design file when the difference is intended.

## 3. Show

**Chat:** embed the images with their absolute paths:

```markdown
![Sessions, phone](/abs/path/.screenshots/after/1-sessions--phone.png)
```

**Issues and PRs:** publish the folder with `--publish <label>`. It uploads the exact files to the `screenshots` branch, prints Markdown to paste, and saves it as `comment.md` in the folder. App screenshots must be captured with `--anonymize` first.

```bash
bun run screenshot /sessions --login admin --anonymize --out .screenshots/after
bun run screenshot --publish pr-123-after --out .screenshots/after

bun run design render "Sessions (" --out .screenshots/design
bun run screenshot --publish issue-sessions-design --out .screenshots/design
```

- PR: add a **Screenshots** section to the description, or post the Markdown with `gh pr comment <number> --body-file .screenshots/after/comment.md`.
- Issue: add the Markdown to the issue body, or comment with `gh issue comment <number> --body-file <dir>/comment.md`. Before the issue exists, use a label such as `issue-sessions-layout`.

## Privacy

The repository is public, so the design file and all published images are public too. The development database contains people's names.

- Never copy names, emails, or addresses from the database into the design file. Git history keeps them even after you remove them.
- `--anonymize` replaces user names, short names, and emails with placeholders such as `Spiller 7`, including text that renders after the page loads. `--publish` refuses app screenshots captured without it.
- Before you publish, open each image and check that no real names, emails, or other personal data remain. Anonymizing only covers user fields, so session names, comments, and descriptions stay as they are.
- Never publish `/admin` or a user's edit form.
