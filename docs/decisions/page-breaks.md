# Decision: how to show where pages break

- **Status:** Decided
- **Date:** 2026-12-24
- **Issue:** [#101](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/101)

## Question

The page count is only known when the PDF is downloaded. A tester asked to see page break lines on the resume preview. The preview is HTML and the PDF is drawn separately by jsPDF with its own font, sizes and shrink-to-fit, so how to show page breaks needed choosing before building.

## Options compared

1. **Show the real PDF in the app,** in an `<iframe>` from a blob URL. Exact in every way. It brings the PDF viewer's own toolbar and page list, differs between browsers, is expected to be harder to use with a screen reader, and has little room on a phone.
2. **The page count and a divider where each page starts,** taken from the PDF layout. `build` in [`src/lib/pdf.ts`](../../src/lib/pdf.ts) handles the resume line by line and adds pages itself (`need`), so it can report the line each page starts on. The line is exact. Fonts and line wrapping in the preview still differ from the PDF. It ties the preview to the PDF code.
3. **The page count only.** The smallest change, but it doesn't say where the break falls, which is what the tester asked for.
4. **Not now.**

## What was checked

All on 2026-12-24, on macOS.

| Fact | How it was checked | Result |
| --- | --- | --- |
| The layout can report page starts | A scratch copy of `pdf.ts` recorded the line at each added page, run in Node 26.13.0 with the app's fonts and made-up resumes of 1 to 6 pages. | It reported a start for every page after the first. In these runs every page started at the beginning of a line. The code also allows a break partway through a wrapped line, so that case needs handling. |
| It is fast enough to run while someone edits | The same runs. | One layout took 3 to 10 ms. The slowest case, a resume too long for its page limit, took about 90 ms, because up to 19 layouts are tried. Not measured in a browser or on a slower computer. |
| An embedded PDF displays in Electron | A throwaway Electron 45 window with `contextIsolation`, no `nodeIntegration`, `sandbox` and remote requests cancelled. | It displayed a one-page PDF from a blob URL, with the viewer's toolbar and page list. This was not the app's own window. |

**Not checked:** embedding a PDF in Chrome, Safari or Firefox, or with a screen reader. The chosen option has not been checked in any browser, because it isn't built. The build issues, [#129](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/129) and [#130](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/130), include checking it in a real browser or the app.

## Decision

**Show the page count and a divider where each page starts (option 2),** in both the Preview tab and the draft preview on the Edit tab. The main reason: it answers where the break falls, using the real PDF layout, in ordinary HTML that works with a keyboard, a screen reader and a phone width.

## Consequences

- It is built in two steps: [#129](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/129) (the Preview tab), then [#130](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/130) (the draft preview, which comes from [#98](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/98)).
- The page count and dividers must use the same page limit and shrink-to-fit steps as the download, so they can't disagree with it. A change to the PDF layout changes them too.
- The dividers show where a page starts, not how it looks: spacing, fonts and line wrapping still differ from the PDF.
- The PDF code (about 400 KB) and its fonts (about 90 KB) load when a preview opens, not only on download. They come from the app itself, so nothing is requested from outside.
- Embedding the PDF can be looked at again if the dividers turn out not to be enough.
