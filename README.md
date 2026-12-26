# Search Pipeline & Tracker

A free, open-source job search tracker that runs on your own computer. It keeps every version of your resume, shows which version went to each company and each person, tracks where every application stands, and saves a history of your LinkedIn headline. Your data lives in one file on your machine: no account, no cloud, no tracking.

**Try it in your browser, no install:** [the browser version](https://natalia-builds.github.io/search-pipeline-and-tracker/) (the same tracker, with data kept in your browser instead of a file)

**Download it for your computer:** installers for macOS, Windows and Linux are on the [latest release](https://github.com/natalia-builds/search-pipeline-tracker-app/releases/latest). The [install steps](#how-to-use-it) explain the warning you will see the first time, because the installers aren't signed.

## Contents

- [Status](#status)
- [Who it's for and the problem it solves](#who-its-for-and-the-problem-it-solves)
- [What it does today](#what-it-does-today)
- [Design decisions and tradeoffs](#design-decisions-and-tradeoffs)
- [Roadmap](#roadmap)
- [Limitations and known gaps](#limitations-and-known-gaps)
- [How to use it](#how-to-use-it)
  - [Install the app](#install-the-app)
  - [Or run it from the source code](#or-run-it-from-the-source-code)
  - [First steps](#first-steps)
  - [Your data and backups](#your-data-and-backups)
  - [Moving over from the browser version](#moving-over-from-the-browser-version)
- [For developers](#for-developers)
  - [Run it for development](#run-it-for-development)
  - [Where things live](#where-things-live)
  - [Contributing](#contributing)
  - [License](#license)

## Status

**Version 1.1.0, small improvements on 1.0.0, the first release with installers.** Version 0.1.0 was the first release of the local app, which had to be run from the source code. It works end to end and has automated tests for the server (including its security checks), the browser-side saving, and the resume logic. The screens come from the [browser version](https://github.com/natalia-builds/search-pipeline-and-tracker), which was released first. This version changes where the data lives.

The [latest release](https://github.com/natalia-builds/search-pipeline-tracker-app/releases/latest) has an installer for macOS (Apple silicon), Windows (64-bit) and Linux (64-bit). **What has been tested:**

- The automated tests passed on macOS, Windows and Linux when the 1.1.0 release candidate (1.1.0-rc.2) was built, and each installer was built on its own system. Version 1.1.0 has the same code as that candidate; only the version number differs.
- A person has opened only the macOS installer. The maintainer downloaded the 1.1.0-rc.2 file from its release (its checksum matched the published list) and tried the changes listed below. Nobody has yet run the Windows or Linux installer on Windows or Linux, and the 1.1.0 files themselves were not opened separately.
- The installers aren't signed, so macOS and Windows are expected to warn about an unidentified developer the first time. On a Mac this was seen with the downloaded 1.1.0-rc.2 file: macOS blocked it until **Open Anyway** was chosen in System Settings, and then it opened. The Windows warning has not been seen. [How to use it](#how-to-use-it) has the steps.

**Changes in 1.1.0.** Small improvements, found while testing the downloaded app: dropdown arrows have more room from the edge of the box; the suggested version name follows the numbers shown in History; saving a version with a name that is already used is refused, with the error shown under the name box; the Save version button is turned off, with the reason beside it, when there is nothing to save; and problems now appear in red at the top of the window, with the word "Problem:", wherever the page is scrolled. Their automated tests passed on Linux, Windows and macOS in CI, and each was checked in a browser. Screen readers (VoiceOver), Safari and Firefox have not been tested for these changes.

**On `main`, not yet in a release.** Since 1.1.0, the source code has resume formatting fixes from a second round of testing (stage 7 of the [Roadmap](#roadmap)): job titles in bold, dates on the right on a company line as well as a title line, two roles at one company in the sample and the format help, italics and bold italics, a warning when dates have no Tab before them, and a **Tidy pasted text** button for text pasted from a PDF. It also has a choice of three sample resumes, and new users start with no one's personal checks switched on. For editing and preview (stage 8), it also has a draft preview beside the editor, the formatting help in the same place, the formatting example as a PDF, and the page count and page breaks in both previews. For getting started (stage 9), it has set-up markers on the sections that aren't started or need attention, and a getting-started list. For AI assistant access (stage 5), the formatting help has a button that copies formatting instructions to paste into an AI tool; the instructions have been tried with Claude Haiku on the three sample resumes, and in a ChatGPT chat during the 1.2.0-rc.1 trial ([#143](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/143)). Other AI tools have not been tried. Running from the source code (`npm start`) has these changes; the installers don't until the next release. Their automated tests pass on Linux, Windows and macOS in CI, and each was checked in Chromium, including at a 375-pixel width in light and dark mode. Safari, Firefox and screen readers have not been tested for them.

Also on `main`, not yet in a release: while a resume is being edited, **Discard draft** appears beside **Save version** as soon as the text differs from the current version, and **Undo discard** brings the draft back ([#158](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/158)). It has a browser test with accessibility scans, and was checked in Chromium, including at a 375-pixel width in light and dark mode. It has not been tried in the app window, in Safari or Firefox, or with a screen reader.

Also on `main`, not yet in a release, is a note about what changed ([#145](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/145)). After an update, one line at the top gives the new version until it is opened or dismissed, and Settings has a "What's new" panel with the version in use. It has unit tests and an automated accessibility check, and was checked in Chromium with sample data, including at a 375-pixel width in light and dark mode. Earlier versions in the panel were checked with the version raised to 1.2.0-rc.1 in a temporary copy. It has not been tried in the app window, in Safari or Firefox, or with a screen reader.

Also on `main`, not yet in a release, is a fix for the copy buttons in the app window ([#141](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/141)): the window refused every browser permission, including writing to the clipboard. It now allows that one, for the app's own page only. The rule has automated tests. In the window on a Mac, opened from the source code, **Copy as plain text** put the sample resume on the clipboard, and reading the clipboard, location, notifications, camera and microphone were still refused. The other copy buttons use the same code and were not pressed. The fix has not been tried in a built installer, or on Windows or Linux.

Also on `main`, not yet in a release, is a fix for the app window losing unsaved drafts when it is closed ([#142](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/142)), along with the open section and the choice to hide the set-up reminders. These are kept in the browser's storage, which belongs to one port, and the window used a new port every time. It now uses port 14321, or another free port if that one can't be used. The port choice has automated tests. In the window on a Mac, opened from the source code, a resume draft and hidden set-up reminders were still there after closing and reopening. The fix has not been tried on Windows or Linux.

Also on `main`, not yet in a release, is a change to the sample resumes ([#153](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/153)): each one now fills in only a resume and its checks, and leaves Applications, Contacts and LinkedIn headline empty. Entries already loaded from an older sample stay as they are. It has automated tests. All three samples were loaded in Chromium from both places that offer them, and the accessibility scan found no violations in light and dark mode, including at a 375-pixel width. It has not been tried in the app window, in Safari or Firefox, or with a screen reader.

## Who it's for and the problem it solves

Anyone running a job search who tailors their resume for each role. A search produces many versions of a resume, many applications, and people who passed the resume along. It gets hard to say which version a company, or a former colleague, actually has. A spreadsheet can list where you applied, but it can't hold each version or compare them. Hosted trackers keep your resume and your contacts' details on someone else's servers.

The tracker is built around four things:

1. **Resume versions:** save a new version each time you tailor it, with a note about what changed, and compare any two.
2. **Applications:** track each role from Interested to Offer, and record the version you sent.
3. **Contacts:** record who you shared a version with outside an application, and get a warning when they have an older one.
4. **LinkedIn headline:** keep every headline you've used, with when and why it changed.

A version you've sent somewhere can't be deleted, so you always have a record of what each company or person received.

## What it does today

- **Resume:** compare any two versions line by line, download a PDF that fits the page limit you choose (any length, or 1 to 4 pages, as real text that applicant tracking systems can read), and copy the resume as plain text for application forms. A draft can be previewed beside the editor without saving a version, and both that preview and the Preview tab show the PDF's page count and where its pages break. Simple marks give headings, bullets, bold, italics, and dates lined up on the right, and **Tidy pasted text** fixes the bullets, wrapped lines and dates of text pasted from a PDF. A sample resume (a software engineer, a product manager or a customer success manager) shows how it all looks. A button in the formatting help copies instructions to paste into an AI tool along with your resume, so the tool can put it into these marks; the app itself sends nothing. That button, the formatting, Tidy pasted text, the choice of samples, the draft preview, the page count and the page breaks are on `main`, not yet in a release (see [Status](#status)).
- **Getting started:** a ring beside a section's name means it isn't started, and a diamond means it needs attention, with the reason under the heading on Resume, LinkedIn headline and Settings. A list of three first steps (your resume, your name and checks, and a role you're applying for) stays until all three are started. Hiding it also hides the "not started" markers, and Settings can bring both back. The markers and the list are on `main`, not yet in a release.
- **Checks you set up yourself:** words every version must include, the years of experience you claim, team sizes, words to avoid, em dashes, and a pay floor. Nothing is built in, so every check comes from your own settings. One formatting check always runs: a warning when a line ends in a date range with no Tab before it.
- **Applications:** flags for overdue next steps, no posted pay range, pay below your floor, and work setups you want to avoid. Ended roles (rejected, withdrawn, or closed) leave the Active count.
- **Contacts:** which version each person has, and follow-up dates.
- **LinkedIn headline:** a count against LinkedIn's 220-character limit, and a check that the numbers in your headline match your current resume.
- **Backup and restore:** a download of everything as one file, and a restore from it.
- **What's new:** after an update, one line at the top names the new version, with buttons to see what changed or dismiss it. Settings always shows the version in use and what changed in it, with earlier versions folded away. The notes are part of the app, so nothing is requested from anywhere. This is on `main`, not yet in a release.

<img src="docs/screenshot.png" width="600" alt="The tracker showing a sample software-engineer resume for a made-up job seeker, Jordan Rivera. Tabs across the top read Resume, Applications (4), Contacts (1), LinkedIn headline, and Settings and backup. The resume preview sits beside a Checks panel with five passing checks (no em dashes, includes a required word, none of your words to avoid, experience years match, team sizes match) and a size panel showing 315 words, 2,112 characters, and 13 bullets.">

## Design decisions and tradeoffs

- **The data is a file you own, not browser storage.** The browser version keeps everything in the browser, so clearing the browser's data erases it. This version saves to one SQLite file (`data/tracker.sqlite`) on the person's computer, and the backup download still works. The tradeoff is that it's tied to one computer and nothing syncs between computers. Running it from the source code also needs Node.js and a terminal, which the installers don't.
- **Private by default.** There are no accounts, no cloud, no analytics, and no requests to other websites. Fonts and libraries are bundled. The server listens only on `127.0.0.1`, rejects requests with the wrong Host or Origin or without the app's own header, and sends no cross-site permission headers, so a website open in another tab can't read or change the data. The tradeoff is that the project has no usage numbers and can only learn how people use it if they say so.
- **Never lose data silently.** Every save carries a revision number, and the server refuses a save from an out-of-date window instead of overwriting newer work. A failed save is kept and retried, with a visible warning. Data the app can't read is set aside before anything overwrites it. The server keeps one copy of the previous data per day for 30 days. The tradeoff is that if two windows are open and both change something, the older one has to reload and redo its change.
- **Reuse the working screens and change only how they save.** Saving moved behind a small get-and-set store (`serverStore.ts`) that talks to the server, so the existing logic and its tests didn't change. The whole library is stored as one JSON document, not as separate database tables. That keeps backups from the browser version loading unchanged and is plenty for a job search. The tradeoff is that the database can't be searched by application or contact, which would matter if a future feature needed it.
- **A packaged app built with Electron.** The server is Node and uses `node:sqlite`, and Electron brings its own Node, so the existing server runs inside the app unchanged. The other option, Tauri, would have needed Node shipped alongside it or the server rewritten in Rust. The tradeoff is size: each installer is between 120 and 126 MB. The installers are also unsigned, because signing needs paid developer certificates, so macOS and Windows warn on first open. See the [decision record](docs/decisions/installer.md).
- **Nothing to compile.** SQLite comes from Node itself (`node:sqlite`), so installing from the source code means `npm install` with nothing to build for your operating system. The tradeoff is that it needs a recent Node (22.23.4 or newer, set by Astro), and Node still labels this module experimental in some versions, so the start scripts hide its warning.
- **Nothing personal is built in.** No name, employer, number, or city is written into the code. Every check and threshold comes from the person's Settings.
- **Accessibility is a requirement, not an extra.** The screens aim to meet WCAG 2.2 Level AA: real HTML controls, full keyboard use, labels on every field, errors linked to their field, results announced to screen readers, and enough contrast in light and dark mode. [Limitations](#limitations-and-known-gaps) says what hasn't been verified.
- **Small, reviewed changes.** Every change goes through a pull request that is tested and built on Linux, Windows and macOS, each with two Node versions, before it merges. That caught a wrong minimum Node version in the very first pull request.

**Deliberately not built:** accounts or sign-in, hosting or syncing between computers, analytics or tracking, and requests to other websites.

## Roadmap

Live progress for each stage is on the [milestones page](https://github.com/natalia-builds/search-pipeline-tracker-app/milestones).

The first stage, a double-click installer for macOS, Windows and Linux, shipped as version 1.0.0 (see [Status](#status)). The stages after it:

2. **Broader testing and accessibility.** Running the tests on Windows and macOS in CI ([#14](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/14)) and a start-up smoke test that runs the `npm start` path on every system in CI ([#15](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/15)), and written [accessibility checks](docs/accessibility-checks.md) with a local axe scan ([#17](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/17)), an automated accessibility check that scans each section with axe in CI ([#16](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/16)), and a fix for the landmark problem the scan found ([#79](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/79)) are done. Next, testing by a person with VoiceOver ([#18](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/18)) and in Safari and Firefox ([#19](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/19)), then an update to this README with what was verified ([#20](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/20)).
3. **Signed installers.** A written decision on whether and how to sign the installers, so macOS and Windows stop warning about an unidentified developer ([#34](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/34)). Signing itself is only planned if that decision is to go ahead. It may be "not now".
4. **Improvements from first testing.** Shipped as version 1.1.0: more room between the dropdown arrow and the edge of the box ([#39](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/39)), a default version name that follows the numbers shown in History ([#40](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/40)), a check that stops two versions from sharing a name ([#41](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/41)) with its error shown under the name box ([#48](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/48)), a Save version button that is turned off when there is nothing to save ([#49](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/49)), and problems shown in red where they can be seen ([#50](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/50)).
5. **AI assistant access.** A written decision on whether and how an AI tool such as Claude or ChatGPT could read the resume and save an updated version into the app, weighed against the app's promise that nothing leaves the computer ([#56](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/56)). Until then, copying the resume as plain text into an AI tool and pasting the result back works with any of them. Building anything is only planned if the decision is to go ahead. It may be "not now" or "not planned". Separately, a button that copies the formatting rules as instructions to paste into an AI tool is done on `main`, not yet in a release ([#105](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/105)). It sends nothing from the app, so it does not depend on that decision. The decision is still open, so this stage isn't finished.
6. **Sample data for more roles.** Done on `main`, not yet in a release: a product-manager sample ([#68](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/68)), the buttons that choose between samples ([#107](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/107)) and a customer-success sample ([#69](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/69)).
7. **Resume formatting fixes.** Done on `main`, not yet in a release. From the second round of testing: dates that stay inside a heading line ([#93](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/93)), italics for publications and other text ([#94](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/94)), with the italic fonts the PDF needs for them ([#115](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/115)), job titles that stand out from the bullets ([#95](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/95)), two roles at one company in the sample and the format help ([#104](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/104)), a warning when dates have no Tab before them ([#96](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/96)), and a button that tidies text pasted from a PDF ([#97](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/97)).
8. **Editing and preview.** Done on `main`, not yet in a release: seeing a draft without saving a version ([#98](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/98)), the formatting help beside the editor ([#99](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/99)), the formatting example as a PDF ([#100](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/100)), a written decision on [how to show where pages break](docs/decisions/page-breaks.md) ([#101](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/101)), then the page count and page breaks on the Preview tab ([#129](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/129)) and in the draft preview ([#130](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/130)). Also a fix for company dates that could land on a different page from the company name ([#132](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/132)).
9. **Getting started.** Done on `main`, not yet in a release: showing which sections are set up ([#102](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/102)), with a marker on each section and a short checklist for new users ([#103](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/103)).
10. **Checks you control.** New users start with no one's personal checks switched on ([#119](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/119)), done on `main`, not yet in a release. Next, a written decision on whether people can create their own resume checks ([#120](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/120)). Building custom checks is only planned if that decision is to go ahead. It may be "not now".
11. **Release 1.2.0.** The copy buttons working in the app window ([#141](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/141)), done on `main`, not yet in a release. Keeping unsaved drafts when the desktop app is closed ([#142](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/142)) is also done on `main`, not yet in a release. Showing what's new after an update and in Settings ([#145](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/145)) is also done on `main`, not yet in a release. Recognizing dates with two-digit years, and dates that touch the job title, ([#150](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/150)) is also done on `main`, not yet in a release. Putting the AI tool instructions first in the formatting help ([#151](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/151)) is also done on `main`, not yet in a release. Making each sample fill in only a resume and its checks ([#153](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/153)) is also done on `main`, not yet in a release. Showing **Discard draft** while typing, with a way to undo it, ([#158](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/158)) is also done on `main`, not yet in a release. A trial release, 1.2.0-rc.1 ([#143](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/143)), is published. Next, a second trial release, 1.2.0-rc.2, then version 1.2.0 with everything added since 1.1.0 ([#144](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/144)).

Beyond these, nothing is committed.

## Limitations and known gaps

- **The installers aren't signed.** macOS and Windows are expected to warn that the app is from an unidentified developer the first time you open a downloaded copy, and macOS blocks it until you choose Open Anyway (seen on a Mac with the downloaded 1.1.0-rc.2 file). Signing needs paid developer certificates, or a free one with conditions for open-source projects. Whether to sign is an open decision ([#34](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/34)). [Install the app](#install-the-app) has the steps.
- **Only the macOS installer has been opened by a person,** and that was the downloaded 1.1.0-rc.2 file, not the final 1.1.0 file. The Windows and Linux installers are built and their automated tests pass, but nobody has run them on Windows or Linux, so they may have problems nobody has seen. The automated tests on pull requests now also run on Windows and macOS, and they pass there. That shows the code and its tests work on those systems, not that a person has used the app on them.
- **The installers cover three kinds of computer:** Macs with Apple silicon (not Intel Macs), 64-bit Windows and 64-bit Linux. Each file is between 120 and 126 MB.
- **Copy buttons in the 1.1.0 installers are expected not to work.** **Copy as plain text** and **Copy example** need to write to the clipboard, which the 1.1.0 app window refuses; the failure was seen in a later build of the app, not in the 1.1.0 files. It is fixed on `main`, not yet in a release. Copying in a browser, with `npm start`, is not affected.
- **The 1.1.0 installers are expected to lose an unsaved draft when the app is closed,** along with the open section. This has not been checked with the 1.1.0 files themselves. Saved versions, applications and settings are not affected, and neither is `npm start`. It is fixed on `main`, not yet in a release. With the fix, it still happens while another program is using port 14321: the app opens on another port, where earlier drafts don't show and drafts typed there don't show the next time the usual port is used. Save a version to keep the text.
- **No automatic updates.** To update, download the new installer and replace the app. Your data is stored outside the app, so it should be kept. Download a backup first to be safe.
- **Accessibility isn't fully verified.** The screens have been checked for color contrast in light and dark mode, use at a 375-pixel phone width, labels and error messages on form fields, keeping keyboard focus in place, and announcing results to screen readers. A person hasn't tested them with a screen reader, in Safari or Firefox, or in a full review.
- **One person per install.** There's no sign-in, so anyone who can open this computer's browser to the app can see the data. Run it only on a computer you trust.
- **Nothing syncs between computers.** Use a backup file to move your data.
- **With `npm start`, the data folder is inside the project folder.** Deleting the folder deletes the data and the daily copies, because the copies live in the same file. The app window (`npm run desktop`) keeps its data in the operating system's app-data folder instead. Download a backup now and then either way.
- **PDFs are US Letter only,** and the tool's text is English only.
- **Resumes use simple marks** for headings, bullets, bold, italics, and dates. There are no tables, columns, images, or custom fonts. See [Formatting your resume](docs/formatting-your-resume.md).
- **Tidy pasted text only fixes what it can tell apart.** It joins a wrapped line onto the bullet above only when the line starts with a lowercase letter, a digit or punctuation, or the bullet ends in a hyphen or comma, so a wrapped line that starts with a capital has to be joined by hand. Headings lost in a PDF paste have to be marked again with `#`, and wrapped lines that aren't bullets are left as they are. It puts a Tab before a date range at the end of a line, not before a single date.

---

## How to use it

### Install the app

Open the [latest release](https://github.com/natalia-builds/search-pipeline-tracker-app/releases/latest) and download the file for your computer from its list of files:

| Your computer | File to download |
| --- | --- |
| Mac with Apple silicon (M1 or later) | `Job-Search-Tracker-<version>-arm64.dmg` |
| Windows, 64-bit | `Job-Search-Tracker-<version>-x64.exe` |
| Linux, 64-bit | `Job-Search-Tracker-<version>-x86_64.AppImage` |

There is no installer for Intel Macs. If that's your computer, [run it from the source code](#or-run-it-from-the-source-code) instead. Each file is between 120 and 126 MB.

1. **Install it.**
   - **macOS:** open the `.dmg`, drag **Job Search Tracker** onto **Applications**, then open it from there.
   - **Windows:** run the `.exe`. It is built as a one-click installer for your own user account.
   - **Linux:** make the file runnable with `chmod +x Job-Search-Tracker-*.AppImage`, then run it.
2. **Expect a warning the first time.** The installers aren't signed with a developer certificate, so a downloaded copy is blocked until you allow it.
   - **macOS:** try to open the app, then open **System Settings → Privacy & Security**, scroll to **Security**, choose **Open Anyway**, and enter your login password. These steps come from Apple's guide for macOS 15 and later. The button stays available for about an hour after you try to open the app.
   - **Windows:** Windows is likely to show "Windows protected your PC". Choose **More info**, then **Run anyway**. This is expected and hasn't been seen on a real Windows computer.
   - **Linux:** no warning is expected. Some newer Linux versions restrict a sandbox that the app's browser engine uses, and the app may not start until it is run with `--no-sandbox`. This is expected from how other Electron apps behave and hasn't been seen with this one.
3. **Optional: check the download.** `SHA256SUMS.txt` on the release lists a checksum for each file. Compare it with the result of `shasum -a 256 <file>` on macOS or `sha256sum <file>` on Linux. It shows the file wasn't damaged or swapped. It is not a signature.

[Building the installers](docs/installer.md) has more detail on all of this and on what was and wasn't tested. Your data is saved on your computer, not inside the app: see [Your data and backups](#your-data-and-backups).

### Or run it from the source code

If there's no installer for your computer, or you'd like to see the code, you can run it with Node.js. You need [Node.js](https://nodejs.org) 22.23.4 or newer (24 is recommended) and [Git](https://git-scm.com).

```bash
git clone https://github.com/natalia-builds/search-pipeline-tracker-app.git
cd search-pipeline-tracker-app
npm install
npm start
```

Then open **http://localhost:4321** in your browser. The first `npm start` takes a few extra seconds to build the app.

To stop it, press **Ctrl+C** in the terminal. Your data is kept. To use a different port: `npm start -- --port 4400`. To update later, run `git pull`, then `npm install`, then `npm start -- --rebuild`.

### First steps

1. Under **Try it with a sample resume**, choose one (for example **Software engineer**) to see a made-up job seeker's resume and its checks. Applications, contacts and the LinkedIn headline stay empty. When you're ready for your own, go to **Settings and backup → Delete everything**.
2. **Paste your resume** and select **Save version**. See [Formatting your resume](docs/formatting-your-resume.md).
3. **Set up your checks** in **Settings and backup**. All of them are optional.
4. **Add applications** as you pursue roles, and pick the resume version you sent.
5. **Download a backup** from **Settings and backup** every week or two.

### Your data and backups

Everything is saved in one SQLite file, `tracker.sqlite`. Where it lives depends on how you run the app:

- **`npm start`** saves to `data/tracker.sqlite` inside the project folder. To keep it somewhere else, set `SPT_DATA_DIR` before starting: `SPT_DATA_DIR=~/Documents/job-search npm start`. The `data` folder is excluded from Git, so it won't be committed by accident.
- **The installed app, and `npm run desktop`** (the same app opened from the source code), save to a `data` folder inside the operating system's app-data folder for "Job Search Tracker". `SPT_DATA_DIR` still wins if you set it.
  - macOS: `~/Library/Application Support/Job Search Tracker/data/tracker.sqlite`. This is the path that has been checked.
  - Windows: `%APPDATA%\Job Search Tracker\data\tracker.sqlite`. Expected from Electron's documented locations, not yet checked.
  - Linux: `~/.config/Job Search Tracker/data/tracker.sqlite`. Expected from Electron's documented locations, not yet checked.

The two ways don't share data: the window starts empty the first time, even if you have used `npm start` before. To bring your data over, the safest way is in the app: in the `npm start` version choose **Settings and backup → Download backup**, then in the window choose **Settings and backup → Restore from a backup file**. You can also copy the file. Quit both apps first, then copy `data/tracker.sqlite` from the project folder into the window's `data` folder (create it if it isn't there). This replaces anything already saved in the window.

Choose **Settings and backup → Download backup** to save a `.json` file, and keep it somewhere safe, such as a cloud drive. The app reminds you when your last backup is more than two weeks old. Backups and the data file contain your resume and your contacts' details, so keep them as private as the resume itself.

### Moving over from the browser version

Open the [browser version](https://natalia-builds.github.io/search-pipeline-and-tracker/) in the browser you've been using and choose **Settings and backup → Download backup**. Then, in this app, choose **Settings and backup → Restore from a backup file** and pick that file.

---

## For developers

Built with [Astro](https://astro.build) and TypeScript for the screens, a small Node server that uses the SQLite built into Node, [Vitest](https://vitest.dev) for tests, and [jsPDF](https://github.com/parallax/jsPDF) for PDFs. GitHub Actions tests and builds every pull request, and builds the installers for macOS, Windows and Linux and publishes them as a release when a version tag is pushed.

### Run it for development

```bash
npm install      # download the packages the project needs
npm run dev      # app with live reload at http://localhost:4321 (server on 4322)
npm start        # build once, then run the app as people will use it
npm run desktop  # build, then open the app in its own window (Electron)
npm run dist     # build an installer for the system you're on into release/ (unsigned)
npm test         # run the automated tests
npm run build    # build the screens into dist/
npm run smoke    # start the app as `npm start` does and check that it answers
npm run test:a11y  # run the axe accessibility scan on each section (after a build)
npm run preview:a11y  # serve the app with axe on port 4400 for the accessibility scan (scratch data)
```

### Where things live

- [Operations](docs/operations.md): how the project runs day to day: where things live, running and publishing it, outside accounts and secrets, recurring chores, and how work is planned, built and reviewed
- [Accessibility checks](docs/accessibility-checks.md): the automated scan (`npm run preview:a11y`) and the checks by hand to run before a pull request that changes the page
- [Resume formatting guide](docs/formatting-your-resume.md): the marks the editor understands
- [Building the installers](docs/installer.md): how `npm run dist` works, how pushing a version tag builds and publishes installers for macOS, Windows and Linux (`.github/workflows/release.yml`), what the first launch of an unsigned app looks like, and what was and wasn't tested. `electron-builder.yml` is its configuration.
- `server/app.mjs`: the local server. It serves the built app and saves the library through `GET` and `PUT /api/library`, with the checks that keep other websites out. `server/start.mjs` starts it from code, and `server/index.mjs` is the command-line start.
- `src/lib/`: the logic and its tests (formatting, comparing versions, checks, backups, PDFs, sample data). `serverStore.ts` is how the screens save through the server.
- `src/scripts/app.ts`: the interactive page. `src/pages/index.astro`: the page shell. `src/styles/app.css`: styles.
- `scripts/`: the `npm start` and `npm run dev` launchers, and the smoke test (`smoke.mjs`), which CI runs after the build.
- `build/icon.png`: the app icon (drawn from `docs/app-icon.svg`; `npm run icon` redraws it). See [Building the installers](docs/installer.md#the-app-icon).
- `desktop/`: the Electron window for `npm run desktop`. It runs the same local server and shows it in a window, saving to the operating system's app-data folder (see [Your data and backups](#your-data-and-backups)). The first run downloads Electron (about 100 MB or more), and it has only been tried on macOS.
- [CLAUDE.md](CLAUDE.md): the project's principles and working rules

### Contributing

Issues are welcome. [Open one](https://github.com/natalia-builds/search-pipeline-tracker-app/issues) to report a problem or suggest an idea, and open one before a larger change so it can be talked through. Then make a branch, keep the pull request to one purpose, and run `npm test` and `npm run build` before you push. Please keep the app private by default. Never paste your real resume, contacts, or a backup file into an issue, because issues are public.

### License

[MIT](LICENSE). The Carlito font used in PDFs is under the [SIL Open Font License](public/fonts/OFL.txt).
