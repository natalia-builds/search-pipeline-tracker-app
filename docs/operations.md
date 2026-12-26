# Operations

How the project runs day to day. For what it is and why, see the [README](../README.md). For rules, see [CLAUDE.md](../CLAUDE.md).

## Where things live

| What | Where |
| --- | --- |
| Code and history | [natalia-builds/search-pipeline-tracker-app](https://github.com/natalia-builds/search-pipeline-tracker-app) |
| Open work | [GitHub Issues](https://github.com/natalia-builds/search-pipeline-tracker-app/issues), grouped by [milestones](https://github.com/natalia-builds/search-pipeline-tracker-app/milestones) |
| Installers | The [releases page](https://github.com/natalia-builds/search-pipeline-tracker-app/releases), newest at [latest release](https://github.com/natalia-builds/search-pipeline-tracker-app/releases/latest) |
| Automated checks and release runs | The repository's [Actions tab](https://github.com/natalia-builds/search-pipeline-tracker-app/actions): `.github/workflows/test.yml` and `.github/workflows/release.yml` |
| Saved data with `npm start` | `data/tracker.sqlite` in the project folder (ignored by Git), or the folder named by `SPT_DATA_DIR` |
| Saved data in the installed app and `npm run desktop` | A `data` folder in the operating system's app-data folder for "Job Search Tracker" (on macOS, `~/Library/Application Support/Job Search Tracker/data`), or `SPT_DATA_DIR` if set. [Your data and backups](../README.md#your-data-and-backups) lists the other systems. |
| Built installers on a developer's computer | `release/` (ignored by Git) |
| The browser-only version this app grew out of | [natalia-builds/search-pipeline-and-tracker](https://github.com/natalia-builds/search-pipeline-and-tracker) |

The folders in the code are described under "Where things live" in [CLAUDE.md](../CLAUDE.md#where-things-live) and the [README](../README.md#where-things-live).

## Running it locally

Needs Node.js 22.23.4 or newer.

```bash
npm install      # download the packages the project needs
npm run dev      # live-reload page on http://localhost:4321, with the server on 4322
npm start        # build once, then serve the app on http://localhost:4321
npm run desktop  # build, then open the app in its own window (Electron)
npm test         # run the automated tests
npm run build    # build the screens into dist/
npm run smoke    # start the app the way `npm start` does, check that it answers, then stop it
npm run dist     # build an unsigned installer for this computer's system into release/
npm run test:a11y  # scan each section with axe in Chromium (after a build; see Accessibility checks)
npm run preview:a11y  # serve the app with axe on port 4400 for the accessibility scan, with a scratch data folder
```

`npm run desktop` saves to the operating system's app-data folder, not the project's `data/`. To try it without touching that folder, see "Running it" in [CLAUDE.md](../CLAUDE.md#running-it).

### Commit check for Claude Code

`.claude/settings.json` registers a Claude Code hook, `.claude/hooks/check-commit.sh`, that runs before every `git commit` Claude Code makes. It refuses the commit when the branch is `main`, when a file that must never be committed would be included (`.env` files, `data/`, SQLite databases, `backup*.json`, `release/`), or when `npm test` or `npm run build` fails, and shows the reason. It also writes one line per check to `.claude/commit-check.log`, which Git ignores.

The hook runs only in Claude Code on a computer that has this repository checked out. It does not run in Claude Code cloud sessions or for commits made outside Claude Code, so the same rules stay in [CLAUDE.md](../CLAUDE.md#workflow) and the required checks stay on GitHub.

The same file also sets `"attribution": { "pr": "" }`, so Claude Code adds no "Generated with Claude Code" line to pull request descriptions, including in cloud sessions, which read this file from the repository. The `Co-Authored-By` line on commits stays.

## Publishing

There is no website to deploy. A change reaches people as a new installer on a GitHub release.

1. **Every change goes through a pull request.** A GitHub ruleset named "Protect main" (repository Settings, Rules) requires a pull request, blocks force pushes and deletion of `main`, and applies to the maintainer too. It requires no approving reviews, because the maintainer is the only reviewer. It requires the six checks from `.github/workflows/test.yml` to pass, which run the tests, the build and the start-up smoke test on each system, plus the accessibility check (`npm run test:a11y`) on the Ubuntu, Node 24 one: `Test (ubuntu-latest, Node 22.23.4)`, `Test (ubuntu-latest, Node 24)`, `Test (windows-latest, Node 22.23.4)`, `Test (windows-latest, Node 24)`, `Test (macos-latest, Node 22.23.4)` and `Test (macos-latest, Node 24)`. The checks are required by their exact names, so renaming the job, the operating systems or the Node versions in `test.yml` leaves the old names required and blocks every merge until the ruleset is edited to match. Release tags (`v*`) are not affected.

   The setting "Automatically delete head branches" (repository Settings, General) has been on since 2026-11-28, so GitHub deletes a pull request's branch on GitHub when it merges. Local copies are not touched, and because merges are squashed, Git treats the local branch as unmerged: delete it with `git branch -D <name>` once its pull request has merged.
2. **Merging does not publish anything.** It changes `main`, and `test.yml` runs again there.
3. **A release starts from a version tag.** Add the version's notes to `src/lib/news.ts` (a test fails without them), then bump `version` in `package.json` and merge both, then tag that commit `v<version>` and push the tag. `.github/workflows/release.yml` runs the tests and builds the installer on macOS, Windows and Linux, and only if all three succeed does a separate job publish them with `SHA256SUMS.txt` as a release. A tag with a dash, such as `v1.2.0-rc.1`, is published as a prerelease. The steps, what the workflow checks and the releases so far are in [Building the installers](installer.md#releasing-all-three-installers).
4. **Afterwards,** check the run in the Actions tab and that the release lists the `.dmg`, the `.exe`, the `.AppImage` and `SHA256SUMS.txt`. Update the README's Status if the release changes what exists today.

## Scheduled jobs

Not yet. Nothing runs on a timer: `test.yml` runs on pull requests, on changes to `main` and when started by hand from the Actions tab, and `release.yml` runs when a `v*` tag is pushed.

## Outside accounts and secrets

The app itself uses no outside services and has no keys. It makes no outside requests and keeps all data on the person's computer.

| Service | Used for | Where the key lives |
| --- | --- | --- |
| GitHub | Code, issues, milestones, the automated checks (GitHub Actions) and releases | No key is stored. The release job uses the token GitHub creates for each run (`github.token`). |

GitHub's Dependabot alerts are turned on for the repository (repository Settings). They compare `package-lock.json` with GitHub's list of known security problems, show matches on the repository's Security tab, and notify the maintainer as their GitHub notification settings say. Dependabot lists each advisory separately, so its count is higher than `npm audit`'s, which counts each package once: on 2026-12-06 it showed 19 open alerts (15 high, all `tar`, and 4 medium in `glob`, `minimatch` and `tar`) for the same findings. Dependabot's automatic fix pull requests ("security updates") are off.

Signing keys and other secrets are not used. Adding any needs a decision recorded in an Issue first (see [CLAUDE.md](../CLAUDE.md#where-things-live)).

## Recurring chores

### Fonts

The PDF uses four files in `public/fonts/`: `Carlito-Regular.ttf`, `Carlito-Bold.ttf`, `Carlito-Italic.ttf` and `Carlito-BoldItalic.ttf`. They are subsets of Carlito 1.104, a metric-compatible stand-in for Calibri, licensed under the SIL Open Font License (`public/fonts/OFL.txt`). Each holds 199 characters (basic Latin, Latin-1, curly quotes, the bullet, the ellipsis and the figure dash), with hinting and typographic features removed. They are read from the app itself, never from the internet.

The sources are in Google's fonts repository (`google/fonts`, folder `ofl/carlito`) at commit `605c9f29dd5770762bd7ee8ea8ac4ae7664b2b7b`. They were subset with fontTools 4.60.2 in a throwaway environment outside the repository. Run the commands from a new empty folder, replacing `<repo>` with the path to the project:

```bash
python3 -m venv /tmp/spt-fonttools
/tmp/spt-fonttools/bin/pip install 'fonttools==4.60.2'
mkdir /tmp/spt-fonts && cd /tmp/spt-fonts
for f in Carlito-Regular Carlito-Italic Carlito-BoldItalic; do
  gh api -H 'Accept: application/vnd.github.raw' "repos/google/fonts/contents/ofl/carlito/$f.ttf?ref=605c9f29dd5770762bd7ee8ea8ac4ae7664b2b7b" > $f.ttf
done
U="U+0020-007E,U+00A0-00AC,U+00AE-00FF,U+2012,U+2018-201D,U+2022,U+2026"
/tmp/spt-fonttools/bin/pyftsubset Carlito-Regular.ttf --unicodes="$U" --no-hinting --layout-features='' --output-file=check-Regular.ttf
cmp check-Regular.ttf <repo>/public/fonts/Carlito-Regular.ttf && echo "method reproduces the bundled font"
for f in Italic BoldItalic; do
  /tmp/spt-fonttools/bin/pyftsubset Carlito-$f.ttf --unicodes="$U" --no-hinting --layout-features='' --output-file=<repo>/public/fonts/Carlito-$f.ttf
done
```

The `cmp` line must print its message: it shows the method rebuilds the bundled Regular file byte for byte. The results must be 21,284 bytes for `Carlito-Italic.ttf` (SHA-256 `2e363ab72758c4918660715ab749d4a576d4aaed3a254794887d372669ef35e9`) and 27,292 bytes for `Carlito-BoldItalic.ttf` (SHA-256 `bf7ddc5805b59316350ca263ffd10001e6cefbcfff99092e5303ef4b511d83e8`). To add characters, widen `U` and rebuild all four files from the same commit. The same command, run on `Carlito-Bold.ttf` from that commit, also rebuilds the bundled `Carlito-Bold.ttf` byte for byte. The two italic files add about 8 KB to every PDF, because the PDF carries each registered font even before any text uses it.

### Retaking the README screenshot

`docs/screenshot.png` is 1000 by 820 pixels and shows the Resume preview of a sample resume. Retake it when the screens change enough that it no longer matches. This method has only been tried on macOS. It uses a temporary data folder, so it never touches real data.

1. Run `npm run build`.
2. Save this script in the project folder as `shot.mjs`:

   ```js
   import { chromium } from "@playwright/test";
   import { startServer } from "./server/start.mjs";
   import { mkdtempSync } from "node:fs";
   import { tmpdir } from "node:os";
   import { join } from "node:path";

   const server = await startServer({ port: 0, dataDir: mkdtempSync(join(tmpdir(), "spt-shot-")), distDir: "dist" });
   const browser = await chromium.launch();
   const page = await browser.newPage({ viewport: { width: 1000, height: 820 }, colorScheme: "light" });
   await page.goto(`http://127.0.0.1:${server.port}/`);
   await page.getByRole("button", { name: "Software engineer" }).click();
   await page.getByRole("button", { name: "Hide set-up reminders" }).click();
   await page.waitForTimeout(500);
   await page.goto(`http://127.0.0.1:${server.port}/#resume`);
   await page.reload();
   await page.waitForTimeout(1500);
   await page.screenshot({ path: process.argv[2] });
   await browser.close();
   await server.close();
   ```

3. Run `node --disable-warning=ExperimentalWarning shot.mjs docs/screenshot.png`, then delete `shot.mjs`.
4. Check the image. It should show only made-up data.
5. Update the alt text in `README.md` with the tab counts, the checks and the Size panel numbers read from the new image.

### Checking for a fixed electron-builder

`npm audit` reports a high finding in `tar` and 11 moderate ones, all inside electron-builder's build tooling and none in the installed app ([Building the installers](installer.md#known-gaps) explains why they were left). The fix arrives with an electron-builder release that allows `tar` 8. Check once a month, and whenever Dependabot sends an alert:

1. Run `npm audit` and `npm audit --omit=dev`. The second must report none; if it ever doesn't, open an Issue labeled `bug` straight away.
2. Run `npm view electron-builder dist-tags`. While `latest` is still 26.x and 27 appears only under `next` (a prerelease), there is nothing to do.
3. Once a stable release allows `tar` 8 (`npm view electron-builder@latest version`, then `npm view app-builder-lib@latest dependencies.tar` shows `^8` or higher), open an Issue to move to it. A new major version can need configuration changes, so the Issue builds the installer and runs the built app with a throwaway data folder, as [#77](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/77) did.
4. Don't use `npm audit fix --force`, which moves back to electron-builder 25.1.0, and don't force `tar` 8 with npm `overrides`: electron-builder 26 isn't built for it.

### Updating axe

The accessibility scan uses an exact, pinned version of axe-core, so newer rules are missed until the pin moves. Every three months:

1. Run `npm view axe-core version`.
2. If it is newer than the `axe-core` version in `package.json`, open an Issue that follows steps 1 to 4 of [#90](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/90): install that exact version, run the automated check, repeat the scan by hand and update [the accessibility checks](accessibility-checks.md).

## Planning, building and reviewing

Work is split between two Claude models: a more capable one (Opus) plans and reviews, and a faster one (Sonnet, at medium effort) builds. The plan lives in the GitHub Issue, so a build chat needs nothing else to start.

Every chat opens in the project folder, so `CLAUDE.md` loads automatically, and handles one task. Before a chat ends, everything important is written down in the repository or on GitHub.

1. **Plan (Opus):** open a chat, choose Opus, and type `/next`. It reads `CLAUDE.md`, the README Roadmap, open pull requests and the earliest open milestone, then recommends what comes next. Once told to start, it settles the open decisions, then rewrites the Issue so it can be built without further choices: numbered steps naming the files and commands, Done-when checkboxes, and what is out of scope. Work too big for one short session is split into several Issues. A planned Issue gets the `ready to build` label; one still waiting on a decision gets `needs a detailed plan`.
2. **Build (Sonnet):** open a new chat, choose Sonnet and medium effort in the model picker, and type `/build <number>`. It reads the Issue and the project's docs, works on a new branch, runs the tests and the build, checks the change in a browser, and opens a pull request that says what was and wasn't tested. It stops and asks if the Issue is unclear. One Issue per chat. In this project the tests and the build are `npm test` and `npm run build`, and the browser check covers awkward inputs, a 375px width and dark mode.
3. **Review (Opus):** bring the pull request back to a `/next` chat. The review checks the change against the Issue, runs the tests and the build, tries it in a browser (awkward inputs, a 375px width, dark mode, the keyboard), and checks that the README and docs are still accurate. Small fixes go on the pull request's branch. Only verified Done-when boxes are ticked, and merging stays with the maintainer.

Issues that change the same files are built one at a time, each merged before the next starts, so they don't conflict.

**Issues and pull requests.** Every issue starts from a template in `.github/ISSUE_TEMPLATE/`: `task.md` for build work, or `decision.md` for a choice that ends in a record under `docs/decisions/`. Every Done-when item is a real checkbox. Before a pull request is merged, only the boxes that were actually verified are ticked, and a comment on the issue says what was not. "Tests and the build pass" is ticked only once CI is green on the pull request, and a box is never ticked just because the issue is closing. The pull request description says "Closes #N" when every box is verified, so the merge closes the issue, and "Part of #N" while manual testing remains, so the issue stays open. Commit messages always say "Part of #N". GitHub treats a closing word next to an issue number as closing it even when negated, so none is used for an issue that should stay open. While the maintainer is the only contributor, the templates assign new issues to the maintainer, and issues made with `gh issue create` pass `--assignee @me`.
