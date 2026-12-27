// Works out how far each section has been set up, so the app can show it. The sections have the same
// names as in the page's navigation.
import { headlineChecks, resumeChecks, type Check } from "./checks";
import type { Library, Settings } from "./types";

export type SetupLevel = "not started" | "needs attention" | "done";
export interface SetupStatus {
  level: SetupLevel;
  /** Why, in a few plain words. */
  reason: string;
}
export type SetupSection = "resume" | "apps" | "contacts" | "headline" | "settings";

const notStarted = (reason: string): SetupStatus => ({ level: "not started", reason });
const done = (reason: string): SetupStatus => ({ level: "done", reason });
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Problems and warnings both count: anything the Checks panel doesn't pass. */
function fromChecks(checks: Check[], passed: string): SetupStatus {
  const flagged = checks.filter((c) => c.level !== "ok").length;
  return flagged ? { level: "needs attention", reason: `${count(flagged, "check needs", "checks need")} a look.` } : done(passed);
}

/** Whether any check of the person's own is switched on. */
const hasChecks = (s: Settings): boolean =>
  s.flagDashes ||
  s.payFloor > 0 ||
  s.maxBulletsNewest > 0 ||
  s.maxBulletsEarlier > 0 ||
  s.teamSizes.length > 0 ||
  [...s.mustInclude, ...s.toneWords].some((w) => w.trim()) ||
  s.experienceClaims.some((c) => c.area.trim() && c.years > 0);

function settingsStatus(s: Settings): SetupStatus {
  if (s.name.trim()) return done("Your name is filled in.");
  return hasChecks(s) ? { level: "needs attention", reason: "Your name is missing." } : notStarted("Your name isn't filled in yet.");
}

/** The one marked as current, or the newest if none is (an older backup may not say), as the page does. */
const currentOf = <T extends { id: string; n: number }>(list: T[], id: string | null): T | null =>
  list.find((x) => x.id === id) ?? list.reduce<T | null>((newest, x) => (newest && newest.n > x.n ? newest : x), null);

export function setupStatus(lib: Library): Record<SetupSection, SetupStatus> {
  const version = currentOf(lib.versions, lib.currentVersion);
  const headline = currentOf(lib.headlines, lib.currentHeadline);
  return {
    resume: version ? fromChecks(resumeChecks(version.content, lib.settings), "Your current version passes its checks.") : notStarted("No resume saved yet."),
    apps: lib.applications.length ? done(`${count(lib.applications.length, "application", "applications")} added.`) : notStarted("No applications yet."),
    contacts: lib.contacts.length ? done(`${count(lib.contacts.length, "contact", "contacts")} added.`) : notStarted("No contacts yet."),
    headline: headline ? fromChecks(headlineChecks(headline.text, lib.settings, version), "Your current headline passes its checks.") : notStarted("No headline saved yet."),
    settings: settingsStatus(lib.settings),
  };
}
