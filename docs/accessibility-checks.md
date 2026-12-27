# Accessibility checks

Run these on every page a change touches, before opening a pull request. They check the change against WCAG 2.2 Level AA. They don't replace a full review or testing by people who use assistive technology every day, such as the testing in [Issue #18](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/18) and [Issue #19](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/19).

Use the production build (the `preview:a11y` script serves one), not only the development server, which can add its own tools to the page. Check light and dark modes.

## 1. Automated scan

`npm run test:a11y` runs this scan automatically on the opening view of each of the five sections, on Resume's Edit tab with its draft preview (also with page breaks in it), with the formatting help and with an unsaved draft, and on Resume's Preview tab with page breaks (an invented resume several pages long), with a sample resume and made-up test entries in Applications, Contacts and LinkedIn headline (`src/lib/testLibrary.ts`), at desktop and 375px widths, in light and dark mode. It also scans, starting from an empty library, the getting-started list with the set-up markers beside the section names, and Settings with its set-up reminders button and those markers. It scans Settings with an error on both bullet limits, and the Checks panel with a job over its limit. It scans Settings with an error on the words to avoid, and the Checks panel with a person's own advice in it. In both Resume and LinkedIn headline, it scans the question that **Edit from this** asks before it replaces an unsaved draft. It scans the note that says the app was updated, on Resume's Preview and Edit tabs, and Settings with its "What's new" panel, with "Earlier versions" open when the version has earlier ones. Build first (`npm run build`), and install the browser it drives once with `npx playwright install chromium`. CI runs it on the "Test (ubuntu-latest, Node 24)" job. Any violation fails it, and "needs review" items are listed in its output without failing it.

```bash
npm run build
npm run test:a11y
```

For pages and states the automated check doesn't open, such as Resume's History and Compare tabs, the empty app and open forms, scan by hand. Start the local preview with axe included:

```bash
npm run preview:a11y   # builds the app and serves it, with axe at /axe.min.js
```

The preview saves to a new temporary data folder that is deleted when it stops, so it never reads or changes `data/tracker.sqlite`. It listens on port 4400, so it can run beside `npm start` (port 4321). Stop it with Ctrl+C, which also removes the copy of axe from `dist/`.

The app is one page with five sections. Open <http://localhost:4400>, open Resume and choose "Software engineer" under "Try it with a sample resume:". The sample leaves Applications, Contacts and LinkedIn headline empty, so type in an entry in each before scanning them. Then open each section in turn (Resume, Applications, Contacts, LinkedIn headline, Settings and backup). Run this in the browser console, or with the browser's JavaScript tool, on each section in light and then dark mode:

```js
await new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = '/axe.min.js';
  script.onload = resolve;
  script.onerror = reject;
  document.head.appendChild(script);
});
const result = await axe.run(document, {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
});
({ violations: result.violations.map((v) => `${v.id}: ${v.help}`), needsReview: result.incomplete.map((v) => v.id) });
```

Only the local preview has axe; `npm start`, the desktop app and the installers don't. Fix every violation. Look at each "needs review" item by hand. Automated tools catch only some problems, so continue with the checks below.

The scan uses axe-core 4.14.1, pinned in `package.json`, and the automated check uses the same pinned copy. A local copy is used because the browser that Claude Code chats use won't load scripts from outside sites, and a pinned version keeps results comparable over time. To update axe, change the version in `package.json` and in this paragraph together; [Updating axe](operations.md#updating-axe) says when.

### Known "needs review" items

- Resume, the "Page limit" select (`#pageLimit`), light and dark: axe can't work out the background because the select's arrow is a background image. Checked on 2026-12-13 ([Issue #90](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/90)): text 13.49:1 in light mode and 13.44:1 in dark mode. Check again if the select's colors or arrow change.
- Resume, the Edit tab, the "Tailored for" select (`#vApp`), light and dark: the same background-image reason as `#pageLimit`. Checked on 2026-12-24 ([Issue #98](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/98)): text 5.81:1 in light mode and 6.71:1 in dark mode. Check again if the select's colors or arrow change.

## 2. Checks by hand

| What to check | How | WCAG |
| --- | --- | --- |
| Structure | One `h1`, headings in order with no skipped levels, lists and tables use real elements, landmarks are labeled | 1.3.1, 2.4.6 |
| Images | Decorative images have `alt=""`; meaningful ones describe what they show | 1.1.1 |
| Page title | Says what the page is | 2.4.2 |
| Contrast | Text 4.5:1 or higher (3:1 for large text), interface parts and focus outlines 3:1 or higher, in light and dark modes | 1.4.3, 1.4.11 |
| Color | Meaning never depends on color alone | 1.4.1 |
| Reflow | No sideways page scrolling at 320px wide (also check 375px) | 1.4.10 |
| Text spacing | Apply the spacing below; nothing is cut off or overlaps | 1.4.12 |
| Zoom | Double the text size at about 640px wide; nothing is cut off and the page doesn't scroll sideways | 1.4.4 |
| Keyboard | Tab through the whole page from the top: everything works, the order makes sense, and nothing traps focus | 2.1.1, 2.1.2, 2.4.3 |
| Focus | Every focused element has a visible outline, and nothing (such as a sticky header) hides it | 2.4.7, 2.4.11 |
| Target size | Links and buttons are at least 24 by 24 pixels, or have that much space around them | 2.5.8 |
| Links | Each link's text says where it goes | 2.4.4 |
| Changing content | Results and errors are announced (`aria-live`); errors are linked to their field and marked `aria-invalid` | 4.1.3, 3.3.1 |
| Consistency | Navigation and repeated parts look and work the same on every page | 3.2.3, 3.2.4 |

Text spacing to apply for the 1.4.12 check:

```css
* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
p { margin-bottom: 2em !important; }
```

The desktop app (`npm run desktop`) shows the same page in an Electron window. The preview shows only the page, so the window, its menus and its dialogs are checked by hand.

## 3. Say what was and wasn't tested

In the pull request, list the results by WCAG criterion and say plainly what wasn't tested. Usually that includes screen readers, real phones, browsers other than the one used, and Windows high contrast mode. Never describe a page as fully compliant unless it has had a full review.

## 4. Screen reader script

Try these tasks with a screen reader (VoiceOver on macOS, NVDA or Narrator on Windows), without looking at the screen. Note anything that is silent, announced wrongly, unreachable by keyboard, or confusing.

1. Save a resume version: edit the resume, save it, and hear that it was saved.
2. Add an application and change its status: hear the new status.
3. Add a contact and set a follow-up date.
4. Read the Checks panel: each check's name and result are announced, not only its color.
5. Download a backup: find the control, activate it, and hear that it happened.
6. Trigger an error, for example by restoring a file that isn't a backup, and hear the message and which field or control it belongs to.

## 5. Browser matrix

Fill in a row each time a browser is checked with sections 1 and 2. [Issue #19](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/19) fills the first rows.

| Browser and version | Operating system | Date tested | Who tested | Result |
| --- | --- | --- | --- | --- |
| Safari | macOS | | | |
| Firefox | macOS | | | |
| Chrome | macOS | | | |
| Edge | Windows | | | |
| Firefox | Windows | | | |

## 6. Where results go

Each problem gets its own Issue labeled `accessibility`, with steps to reproduce: the section, the browser and operating system, light or dark mode, what happened and what should have happened. Link the Issue from the pull request that found it.
