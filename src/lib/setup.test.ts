import { describe, expect, it } from "vitest";
import { HEADLINE_MAX } from "./checks";
import { SAMPLES } from "./sample";
import { setupStatus } from "./setup";
import { filledLibrary } from "./testLibrary";
import { emptyLibrary, type Library, type Settings } from "./types";

const at = "2026-01-05T12:00:00.000Z";
const withResume = (content: string, settings: Partial<Settings> = {}): Library => {
  const lib = emptyLibrary();
  Object.assign(lib.settings, settings);
  lib.versions = [{ id: "v1", n: 1, label: "v1", note: "", content, createdAt: at }];
  lib.currentVersion = "v1";
  return lib;
};
const withHeadline = (text: string, lib = emptyLibrary()): Library => {
  lib.headlines = [{ id: "h1", n: 1, label: "v1", text, note: "", createdAt: at }];
  lib.currentHeadline = "h1";
  return lib;
};
const withSettings = (settings: Partial<Settings>) => {
  const lib = emptyLibrary();
  Object.assign(lib.settings, settings);
  return setupStatus(lib).settings;
};

describe("setupStatus", () => {
  it("says nothing is started in an empty library, with a reason for each section", () => {
    expect(setupStatus(emptyLibrary())).toEqual({
      resume: { level: "not started", reason: "No resume saved yet." },
      apps: { level: "not started", reason: "No applications yet." },
      contacts: { level: "not started", reason: "No contacts yet." },
      headline: { level: "not started", reason: "No headline saved yet." },
      settings: { level: "not started", reason: "Your name isn't filled in yet." },
    });
  });

  it("says every section is done when all are filled in", () => {
    expect(Object.values(setupStatus(filledLibrary())).filter((s) => s.level !== "done")).toEqual([]);
  });
  it.each(SAMPLES.map((s) => [s.id, s] as const))("says the resume and settings are done in the %s sample, and the rest not started", (_id, sample) => {
    const levels = Object.fromEntries(Object.entries(setupStatus(sample.build())).map(([id, s]) => [id, s.level]));
    expect(levels).toEqual({ resume: "done", settings: "done", apps: "not started", contacts: "not started", headline: "not started" });
  });

  it("says a resume that passes its checks is done", () => {
    expect(setupStatus(withResume("# Pat Lee\nEngineer\t2019 - 2020")).resume).toEqual({ level: "done", reason: "Your current version passes its checks." });
  });
  it("counts a problem in the resume", () => {
    expect(setupStatus(withResume("# Pat Lee", { mustInclude: ["Kanban"] })).resume).toEqual({ level: "needs attention", reason: "1 check needs a look." });
  });
  it("counts a warning in the resume, even for a new user with no checks of their own", () => {
    expect(setupStatus(withResume("# Pat Lee\nEngineer   2019 - 2020")).resume.level).toBe("needs attention");
  });
  it("counts each check that needs a look", () => {
    expect(setupStatus(withResume("# Pat Lee\nEngineer   2019 - 2020", { mustInclude: ["Kanban"] })).resume.reason).toBe("2 checks need a look.");
  });
  it("looks at the current version, not an older one", () => {
    const lib = withResume("# Pat Lee", { mustInclude: ["Kanban"] });
    lib.versions.push({ id: "v2", n: 2, label: "v2", note: "", content: "# Pat Lee\nKanban", createdAt: at });
    expect(setupStatus(lib).resume.level).toBe("needs attention");
    lib.currentVersion = "v2";
    expect(setupStatus(lib).resume.level).toBe("done");
  });

  it("uses the newest version and headline when none is marked as current", () => {
    const lib = withHeadline("Engineer", withResume("# Pat Lee", { mustInclude: ["Kanban"] }));
    lib.versions.unshift({ id: "v2", n: 2, label: "v2", note: "", content: "# Pat Lee\nKanban", createdAt: at });
    lib.headlines.unshift({ id: "h2", n: 2, label: "v2", text: "x".repeat(HEADLINE_MAX + 1), note: "", createdAt: at });
    lib.currentVersion = lib.currentHeadline = null;
    expect(setupStatus(lib).resume.level).toBe("done");
    expect(setupStatus(lib).headline.level).toBe("needs attention");
    // The same answers with the lists the other way round, so it's the number that decides, not the position.
    lib.versions.reverse();
    lib.headlines.reverse();
    expect(setupStatus(lib).resume.level).toBe("done");
    expect(setupStatus(lib).headline.level).toBe("needs attention");
  });

  it("looks at the headline's own checks, and its figures against the current resume", () => {
    expect(setupStatus(withHeadline("Engineer")).headline).toEqual({ level: "done", reason: "Your current headline passes its checks." });
    expect(setupStatus(withHeadline("x".repeat(HEADLINE_MAX + 1))).headline.level).toBe("needs attention");
    expect(setupStatus(withHeadline("Cut costs 45%", withResume("# Pat Lee\n* Cut costs 40%"))).headline.level).toBe("needs attention");
    expect(setupStatus(withHeadline("Cut costs 45%", withResume("# Pat Lee\n* Cut costs 45%"))).headline.level).toBe("done");
  });

  it("needs only a name in Settings", () => {
    expect(withSettings({ name: "Pat Lee" })).toEqual({ level: "done", reason: "Your name is filled in." });
    expect(withSettings({ name: "  " }).level).toBe("not started");
  });
  it.each<[string, Partial<Settings>]>([
    ["a word to include", { mustInclude: ["Kanban"] }],
    ["a word to avoid", { toneWords: ["guru"] }],
    ["years of experience", { experienceClaims: [{ area: "design", years: 5 }] }],
    ["a team size", { teamSizes: [4] }],
    ["the dash check", { flagDashes: true }],
    ["a pay floor", { payFloor: 100000 }],
    ["a bullet limit for the newest job", { maxBulletsNewest: 6 }],
    ["a bullet limit for earlier jobs", { maxBulletsEarlier: 4 }],
  ])("asks for the name when only %s is filled in", (_what, settings) => {
    expect(withSettings(settings)).toEqual({ level: "needs attention", reason: "Your name is missing." });
  });
  it("doesn't count empty rows as checks", () => {
    expect(withSettings({ mustInclude: [" "], experienceClaims: [{ area: "", years: 0 }] }).level).toBe("not started");
  });

  it("counts applications and contacts", () => {
    const lib = filledLibrary();
    lib.applications = lib.applications.slice(0, 1);
    expect(setupStatus(lib).apps).toEqual({ level: "done", reason: "1 application added." });
    expect(setupStatus(lib).contacts.level).toBe("done");
  });
});
