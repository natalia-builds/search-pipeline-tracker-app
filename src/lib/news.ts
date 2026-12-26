// What changed in each version, shown in Settings and offered once after an update. It is part of the
// app, so showing it needs no request to anywhere. Write it for people who use the app, not for developers.
import { version } from "../../package.json";

export interface Release {
  version: string;
  changes: { title: string; text: string }[];
}

/** Newest first. Every version that is released needs an entry: a test compares this with package.json. */
export const RELEASES: Release[] = [
  {
    version: "1.2.0",
    changes: [
      { title: "See your draft as you type", text: "A preview sits beside the editor, with the page count and where each page of the PDF starts. Discard draft is beside Save version, and you can undo it." },
      { title: "Formatting help beside the editor", text: "It has an example you can copy or download as a PDF, and instructions to paste into an AI tool. This app sends nothing." },
      { title: "Better-looking resumes", text: "Job titles are bold, companies can have dates on the right, one company can have several roles, and italics work." },
      { title: "Easier pasting", text: "Tidy pasted text cleans up text from a PDF, and a check points out dates that won't line up." },
      { title: "Getting started", text: "New users get a short list of first steps, and markers show which sections need something. You can hide these reminders." },
      { title: "Three sample resumes", text: "Software engineer, product manager and customer success manager." },
      { title: "Fixed in the desktop app", text: "The copy buttons work, and an unsaved draft is kept when you close the app." },
    ],
  },
  {
    version: "1.1.0",
    changes: [
      { title: "Clearer version names", text: "The suggested name follows the numbers in History, and a name that is already used is refused." },
      { title: "Clearer problems", text: "Problems appear in red at the top of the window, and Save version is turned off when there is nothing to save." },
    ],
  },
];

/** The version of this copy of the app, without a trial ending such as "-rc.1". */
export const APP_VERSION = version;
export const releaseOf = (v: string): string => v.split("-")[0];

/** Above 0 if `a` is the newer version, below 0 if `b` is, 0 if they are the same. Trial endings are ignored. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => releaseOf(v).split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** The notes up to this version, newest first. Notes written ahead of a release stay hidden until it. */
export const releasesUpTo = (current: string, releases = RELEASES): Release[] => releases.filter((r) => compareVersions(r.version, current) <= 0);

/**
 * Whether to say that the app was updated. `seen` is the version last acknowledged on this device, or null.
 * With none, someone who already has data came from a version that didn't keep track; anyone else is new.
 */
export function hasNews(seen: string | null, current: string, hasData: boolean, releases = RELEASES): boolean {
  if (!releases.some((r) => compareVersions(r.version, current) === 0)) return false;
  return seen ? compareVersions(current, seen) > 0 : hasData;
}
