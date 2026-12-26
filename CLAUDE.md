# Search Pipeline & Tracker (local app)

A free, open-source job search tracker that people download and run on their own computer. It grew out of a personal Claude artifact, then a browser-only static site (<https://github.com/natalia-builds/search-pipeline-and-tracker>), and is now a small local app: Astro screens plus a Node server that saves to a SQLite file.

## Principles

- **Private by default:** all data stays on the person's computer, in `data/tracker.sqlite` (or `SPT_DATA_DIR`), or in the operating system's app-data folder for the desktop window. No accounts, no cloud, no analytics, no outside requests (fonts and libraries are bundled, not loaded from CDNs). Don't add any of these without a decision recorded in an Issue.
- **The server only talks to this computer:** it listens on `127.0.0.1`, and `guard()` in `server/app.mjs` rejects a wrong Host (DNS rebinding), a wrong Origin, and requests missing the `X-SPT` header. It sends no CORS headers. Keep all three checks and keep their tests passing.
- **Nothing personal built in:** every check and threshold comes from the person's Settings. Never hard-code a name, employer, number, or city.
- **Backups matter:** keep backup download and restore working, and keep old backups (including ones from the browser version) loading. If the saved data's shape changes, raise `SCHEMA_VERSION` in `src/lib/types.ts` and handle older data in `normalize` in `src/lib/storage.ts`.
- **Never lose data silently:** saves carry a revision number (`baseRev`), and the server refuses a save from an out-of-date window (HTTP 409). Failed saves are kept and retried, and the person is told. Unreadable saved data is set aside (`/api/aside`) before anything overwrites it. The server keeps one snapshot per day for 30 days.

## Where things live

- `server/app.mjs`: the server (static files, `/api/library`, `/api/aside`, SQLite). `server/start.mjs`: `startServer({ port, dataDir, distDir })` starts it from code (port 0 picks a free port) and returns `{ server, port, close }`. `server/index.mjs`: the command-line start (port, data folder, messages, Ctrl+C) built on `startServer`. `server/app.test.mjs` and `server/start.test.mjs`: their tests.
- `src/lib/`: logic with tests (Markdown, diff, checks, storage and backups, PDF, sample resumes). `src/lib/testLibrary.ts` is the engineer sample with applications, a contact and a headline added, for the tests only; the app's own samples are a resume and its checks. `src/lib/serverStore.ts`: a get/set store that saves through the server in the background, so `storage.ts` and the screens didn't have to change.
- `src/lib/news.ts`: what changed in each version, shown in the "What's new" panel in Settings and offered once after an update. It is part of the app, so it needs no request. Write it for people who use the app. Add an entry before raising the version in `package.json`, or a test in `src/lib/news.test.ts` fails. The version last seen is kept in the browser's storage.
- `src/scripts/app.ts`: the interactive page (rendering and event handling). Per-device conveniences (open section, unsaved drafts) stay in the browser's `localStorage`; the library does not.
- `src/pages/index.astro`: the page shell. `src/styles/app.css`: styles and color tokens.
- `scripts/start.mjs` (`npm start`), `scripts/dev.mjs` (`npm run dev`) and `scripts/smoke.mjs` (`npm run smoke`).
- `vitest.config.mjs`: test settings; it skips `.claude/`, where Claude Code keeps worktrees.
- `desktop/main.mjs`: the Electron shell (`npm run desktop`). It starts the server with `startOnUsualPort` and shows it in one window. Keep its security settings: `contextIsolation`, no `nodeIntegration`, `sandbox`, no preload script, navigation limited to the app's own address, external links opened in the default browser, remote requests cancelled, every permission denied except writing to the clipboard from the app's own page. `desktop/urls.mjs` holds the address rules, with tests in `desktop/urls.test.mjs`. `desktop/port.mjs` starts the server on port 14321, or on any free port if that one can't be used, with tests in `desktop/port.test.mjs`. The page keeps unsaved drafts and small choices in the browser's storage, which belongs to one address, port included, so changing the port number leaves them behind. `desktop/dataDir.mjs` decides where the shell keeps its data (`SPT_DATA_DIR`, else `<userData>/data`), with tests in `desktop/dataDir.test.mjs`. The `productName` in `package.json` ("Job Search Tracker") names that folder, so changing it moves where people's data is looked for: don't change it without a migration. The decision to use Electron is in `docs/decisions/installer.md`.
- `build/icon.png` (the master) and `docs/app-icon.svg` (its source, kept out of `build/`): the app icon. After editing the SVG, run `npm run icon`; never make the PNG with macOS QuickLook (`qlmanage`). Details in [The app icon](docs/installer.md#the-app-icon).
- `electron-builder.yml` and `.github/workflows/release.yml`: the installers and releases, described in [docs/installer.md](docs/installer.md). Keep the `!node_modules/**` rule in the config, keep the workflow read-only except the one job that publishes, and add no secrets or real signing keys without a decision recorded in an Issue.
- `docs/operations.md`: where things live on GitHub and on disk, publishing, secrets (none), recurring chores, and the rules for planning, issues and pull requests. Keep it current when any of those change.
- `docs/`: also the README screenshot and the resume formatting guide. The README follows the maintainer's shared structure (Status first, then who it's for, what it does, design decisions, roadmap, limitations, how to use it and developer notes) and is written for a recruiter or hiring manager to skim. Keep its "Status" and "Limitations" honest when things change, and state only facts that can be verified.
- `.github/ISSUE_TEMPLATE/`: `task.md` and `decision.md`. Start every issue from one of them; the rules for issues and pull requests are in [Planning, building and reviewing](docs/operations.md#planning-building-and-reviewing).

## Running it

- `npm start` builds once, then serves `dist/` and the API on `http://localhost:4321`.
- `npm run dev` runs the server on 4322 and Astro's live-reload page on 4321, which proxies `/api` to the server.
- `npm run desktop` builds, then opens the app in an Electron window, on port 14321 or, if that one can't be used, any free port. The first run downloads Electron's binary (about 100 MB or more). It saves to `<OS app-data folder>/Job Search Tracker/data` (on macOS, `~/Library/Application Support/Job Search Tracker/data`), or to `SPT_DATA_DIR` if set, not to the project's `data/`. When testing it, pass `--user-data-dir=<scratch folder>` to Electron so nothing is created in the real app-data folder. It has only been tried on macOS.
- `npm run smoke` (`scripts/smoke.mjs`) starts `scripts/start.mjs` as a separate process on a free port with an empty scratch data folder, checks the page, an empty library, a save read back, and a 403 without the `X-SPT` header, then stops it and deletes the folder. It exits 1 on any failure. Like `npm start`, it builds `dist/` first if there is none. CI runs it after the build, because the unit tests start their own server and would miss a broken launcher.
- `npm run dist` builds the screens, then an installer for the system you're on (on a Mac, a `.dmg` for that Mac's processor type) into `release/`. See `docs/installer.md`.
- To retake `docs/screenshot.png`, follow [Retaking the README screenshot](docs/operations.md#retaking-the-readme-screenshot) in `docs/operations.md`.
- Needs Node 22.23.4 or newer (Astro's minimum; `node:sqlite` itself needs 22.13). Scripts pass `--disable-warning=ExperimentalWarning` to hide its notice.

## Accessibility

Everything must meet **WCAG 2.2 Level AA**: real HTML controls, full keyboard use with visible focus, labels on every field, errors linked to their field with `aria-invalid`, changes announced through the `#status` live region, 4.5:1 text contrast in light and dark mode, never color alone, and no sideways scrolling at 375px. The page redraws its sections, so keep focus on the control the person was using (`render(focusTarget)`). Say what was and wasn't tested. `npm run test:a11y` (Playwright and the pinned axe) runs the automated part, also in CI. The checks to run before every pull request that changes a page are in [docs/accessibility-checks.md](docs/accessibility-checks.md): `npm run preview:a11y` serves the app with axe on port 4400 and a temporary data folder, so a scan never touches real data. `scripts/preview-a11y.mjs` copies axe into `dist/` only for that script; never add that copy to `npm run build`, so axe stays out of the installers.

## Workflow

- Never commit directly to `main`. Use a short-lived branch and a pull request with one purpose.
- GitHub enforces that with the "Protect main" ruleset, which requires the six checks from `.github/workflows/test.yml` by their exact names. Renaming the job, the operating systems or the Node versions in `test.yml` blocks every merge until the ruleset is edited to match: see [Publishing](docs/operations.md#publishing).
- Follow the rules for issues and pull requests (Done-when boxes, "Closes" or "Part of") in [Planning, building and reviewing](docs/operations.md#planning-building-and-reviewing).
- Run `npm test` and `npm run build` before every commit.
- Check changes in a browser: awkward inputs, a 375px phone width, and dark mode.
- This repository is public. Never commit personal resume data, the `data/` folder, backups, or secrets.

## Explaining the work

The maintainer is learning to code. Explain each step and command in plain language before running it, including why teams work this way.
