# Building the installers

`npm run dist` builds an installer for the system you run it on: a `.dmg` on macOS, a one-click `.exe` on Windows and an `.AppImage` on Linux. None of them is **signed with a certificate**. On your own computer you can only build for that computer's system, so the macOS steps below are the ones that have been tried by hand. When a version tag is pushed, GitHub builds all three and publishes them as a release (see [Releasing](#releasing-all-three-installers)). The tool choice (Electron with electron-builder) is recorded in [decisions/installer.md](decisions/installer.md).

## Build it on your Mac

You need what the [README](../README.md#how-to-use-it) asks for (Node.js and Git), and a Mac.

```bash
npm install
npm run dist
```

This builds the screens, then packages them with the server and the desktop window. It produces `release/Job-Search-Tracker-<version>-arm64.dmg`, about 115 MB. The first build downloads Electron and a disk-image helper tool, so it needs an internet connection and takes longer. Later builds reuse them. The `release/` folder is ignored by Git, so installers are never committed.

The installer is built for the kind of Mac you build on. On an Apple Silicon Mac, `arm64`, you get an `arm64` installer. Building for Intel Macs, or for other systems, hasn't been set up.

## Install it

1. Open the `.dmg`.
2. Drag **Job Search Tracker** onto the **Applications** shortcut in the window.
3. Open it from Applications.

The app saves your data in the operating system's app-data folder, not inside the app, so replacing the app with a newer one doesn't touch it. See [Your data and backups](../README.md#your-data-and-backups) for where that folder is.

## The first time you open it

Because the build isn't signed with an Apple Developer certificate and hasn't been through Apple's notarization check, macOS treats a **downloaded** copy as coming from an unidentified developer.

- **A copy you built yourself, on your own Mac, shows no warning.** macOS only flags files that were downloaded. This was checked: the copy installed from the `.dmg` built here had no download flag.
- **A downloaded copy will be blocked the first time.** On macOS 15 (Sequoia) and later, Apple's guide gives these steps: try to open the app, then open **System Settings → Privacy & Security**, scroll to **Security**, choose **Open Anyway**, and enter your login password. The button stays available for about an hour after the attempt. After that, the app opens normally. This was seen on a Mac with downloaded `1.1.0-rc.2` and `1.2.0-rc.2` installers: macOS blocked them the first time, and they opened after **Open Anyway** was chosen in System Settings. If the app starts but never shows a window, restart the Mac and open it again: that is what worked for `1.2.0-rc.1`.
- **The older right-click method is for older macOS.** Control-click then **Open** appears only in Apple's guide for earlier versions, not the one for macOS 15.

Source: Apple, [Open a Mac app from an unknown developer](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/15.0/mac/15.0). The warning dialog itself has not been seen, so the exact wording on your Mac may differ. This will be tested with a real download once installers are published ([#12](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/12), [#13](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/13)).

## Releasing all three installers

Pushing a version tag starts [`.github/workflows/release.yml`](../.github/workflows/release.yml). It builds on a Mac, a Windows and a Linux computer that GitHub provides, and publishes the results as a GitHub release.

1. **Add the version's notes to `src/lib/news.ts`, then bump `version` in `package.json`,** and merge both in a pull request. The app shows the notes in Settings and after an update, and a test fails if the version has none. The installer's file name and version come from `package.json`, not from the tag, and the workflow does not check that the two match.
2. **Tag the merged commit and push the tag:**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. Watch the **Release** run under the repository's Actions tab. When it finishes, the release has the installers and a `SHA256SUMS.txt` file attached. A tag with a dash in it, like `v1.0.0-rc.1`, is published as a **prerelease**, which is a way to let a few people try the installers before the real release.

What the workflow does:

- **Each system builds on its own computer.** A Mac builds the `.dmg` (`Job-Search-Tracker-<version>-arm64.dmg`), Windows builds the `.exe` and Linux builds the `.AppImage`. Each file is named with the version and the processor type it was built for.
- **Tests run first, on each system.** Each build job runs `npm ci` and `npm test` before building. If the tests fail there, that system builds no installer, and the final step, which creates the release, never runs. It only runs when all three builds succeed.
- **Only that last step can write to the repository.** Every other step is read-only. The workflow uses no signing keys and no secrets beyond the automatic GitHub token.
- **It works with a release that already exists.** If a release for the tag already exists, the files are added to it, replacing files with the same name. Otherwise it creates the release with automatically generated notes.
- **`SHA256SUMS.txt`** lists a checksum for each installer, so someone can check a download against it with `shasum -a 256 <file>` on macOS or `sha256sum <file>` on Linux. It isn't a signature. It only shows the file wasn't damaged or swapped after the release was made.

**The releases so far.** `v0.1.0` was made by hand before any installer existed. It has no installers and points at an older commit, and it stays as history. **`v1.0.0`**, published on 2026-11-21, is the first release with installers. The maintainer chose that number, and there was no prerelease first. The workflow built it from `main` (commit `bc03a06`) and attached the `.dmg`, the `.exe`, the `.AppImage` and `SHA256SUMS.txt`. In that run the tests passed on all three systems (all 8 test files each), and each build log was free of the "default Electron icon" message.

**`v1.1.0`** followed on 2026-11-22, after two prereleases. `v1.1.0-rc.1` (from `main` after the version bump in pull request 47) was opened by the maintainer, who found three problems that became issues #48, #49 and #50. `v1.1.0-rc.2` (commit `8e57d44`) contained their fixes. All three builds and the tests passed, its macOS `.dmg` matched the published checksum, and the maintainer tried it and was satisfied. `v1.1.0` has the same code as `v1.1.0-rc.2`; only the version number in `package.json` changed. The tests in the release workflow ran 105 tests across 10 files on each system for `v1.1.0-rc.2`.

**`v1.2.0`** follows two prereleases, both recorded in [#143](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/143). `v1.2.0-rc.1` (commit `a5a72ef`) was downloaded and tried by the maintainer. It froze on its first two launches and opened after the Mac was restarted; the freeze was before any of the app's own code ran, and its cause is not known. The trial led to issues #150, #151 and #153. `v1.2.0-rc.2` (commit `df0e824`) contained those changes. It opened normally after **Open Anyway**, with the saved data in place, and led to issue #158. `v1.2.0` is `v1.2.0-rc.2` plus that change. For `v1.2.0-rc.2`, the release workflow ran 224 tests on each system, and all three installers matched the published checksums.

**Windows and Linux are untested by hand.** Nobody has run the Windows or Linux installers on a Windows or Linux computer. The workflow only proves they build. The notes below come from general knowledge of how these systems behave, not from anything run for this project, so treat them as expectations:

- **Windows:** a downloaded, unsigned installer is likely to show Microsoft's SmartScreen warning ("Windows protected your PC"), with a **More info** link that leads to **Run anyway**.
- **Linux:** an AppImage must be marked as executable (`chmod +x <file>`) before it runs. Some newer distributions, such as recent Ubuntu versions, restrict the kind of sandbox Electron's browser engine uses, which can stop an AppImage from starting until it is run with `--no-sandbox`. That is a known pattern with Electron apps, not something seen with this one.
- **macOS in CI:** the `.dmg` is built on whatever Mac GitHub's `macos-latest` provides. The file name ends in the processor type it was built for (`arm64` means Apple Silicon only), so check the name on the release.

## What "unsigned" means here

The config uses an "ad-hoc" signature (`identity: "-"` in `electron-builder.yml`). That is free, needs no certificate, no Apple account and no secrets, and it does not make the app trusted. It only seals the app's files together. It matters because with signing skipped entirely, the packaged app's seal was broken: `codesign --verify` reported "code has no resources but signature indicates they must be present". With the ad-hoc signature it reports "valid on disk", and the app launched normally on macOS 26.7. macOS may treat an app with a broken seal as damaged, and that has not been tested on a downloaded copy.

Real signing and notarization need a paid Apple Developer Program membership and certificates kept as secrets in CI. That isn't decided or planned. It would be its own decision first.

## The app icon

The icon is a white page with three lines and a green check mark on a blue rounded square. The maintainer chose it, on 2026-11-21, from three drafts, and looked at the installed result and was happy with it. The other two drafts were the website's browser-tab icon enlarged (plain, and it reads as a white rectangle at 16 pixels) and three columns with fewer cards in each, like pipeline stages (it looks like books on a shelf at a glance and gets busy when small). The check mark adds green to the project's blue and white.

- **`build/icon.png`** is the master image: 1024 by 1024 pixels with transparent corners. electron-builder reads it from `build/` by default and makes the macOS (`.icns`), Windows (`.ico`) and Linux icons from it. A single image is enough, per electron-builder's documentation, which asks for at least 512 pixels for macOS and 256 for Windows and Linux.
- **`docs/app-icon.svg`** is the source it is drawn from. It is kept out of `build/` on purpose, because a community report says extra images in that folder can confuse which one electron-builder picks.
- **The margin is deliberate.** The blue square is 824 pixels wide on the 1024 pixel canvas, with transparent space around it, the way macOS app icons are normally drawn, so it doesn't look oversized next to other apps in the Dock.
- **Nothing personal.** The icon holds no personal names or logos.
- **To change it,** edit `docs/app-icon.svg` and run `npm run icon` (`scripts/render-icon.mjs`), which redraws `build/icon.png`. Don't use macOS's QuickLook (`qlmanage`) to make the PNG: it fills the transparent areas with white, and the icon would show a white square around it.
- **`npm run desktop`** shows the same icon in the macOS Dock. An installed app gets it from its own bundle.

## What was tested

On macOS 26.7, Apple Silicon, with the `.dmg` built by `npm run dist`:

- The `.dmg` mounts, and the app copied out of it opens with one window showing the screens.
- A sample chosen under **Try it with sample data**, now labelled **Try it with a sample resume** (for example **Software engineer**) saves (the server reported the data was stored), and **Download PDF** produces a real PDF.
- Closing the window quits the app. Opening it again shows the saved data.
- Contents: the app archive holds only the screens (`dist/`), the server and the desktop shell, about 0.9 MB. Without the `!node_modules/**` rule in `electron-builder.yml`, it also packed about 13,000 files of build tools (94 MB) that the running app never uses.

To avoid touching real data, these checks started the app with Electron's `--user-data-dir` pointed at a scratch folder.

## Known gaps

- **Not tested:** Intel Macs, running the Windows and Linux installers on Windows and Linux, and macOS versions other than 26.7.
- **The icon was only seen on macOS.** The maintainer looked at it there on 2026-11-21 and it looked good, but exactly which views (Finder, the Dock, the `.dmg` window) wasn't recorded, and no screenshots were taken. On Windows and Linux it is only known that the `v1.0.0` build used the same image without errors. Nobody has seen it on those systems.
- **No updates.** To update, build or download the new installer and replace the app. Your data is kept.
- **Ad-hoc signing and library validation.** electron-builder warns that an ad-hoc signature with the hardened runtime can stop an app launching unless an entitlement is added. It launched fine here. If a future macOS blocks it, that entitlement is the first thing to look at.
- **Audit warnings.** As of 2026-12-06, `npm audit` reports 12 findings, all in electron-builder's build tooling: one high in `tar` and 11 moderate (in `glob`, `minimatch` and the packages that depend on them). `npm audit --omit=dev` reports none: nothing from them is inside the installer, and the build only runs on a developer's computer or in CI. Here `tar` unpacks Electron's own downloads and writes the Linux archives; its flaws need a crafted archive. The fix for `tar` is version 8, which electron-builder 26 doesn't allow; only the electron-builder 27 prereleases do. npm's other suggestion, moving back to electron-builder 25.1.0, is an older major version and was not applied ([#77](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/77) records the decision). GitHub's Dependabot alerts watch for a fixed release, and [checking for a fixed electron-builder](operations.md#checking-for-a-fixed-electron-builder) gives the steps.
