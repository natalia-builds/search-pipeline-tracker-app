import { describe, expect, it } from "vitest";
import { APP_VERSION, compareVersions, hasNews, RELEASES, releasesUpTo } from "./news";

const notes = [
  { version: "1.10.0", changes: [] },
  { version: "1.9.0", changes: [] },
];

describe("the release notes", () => {
  it("have an entry for the version in package.json", () => {
    expect(RELEASES.some((r) => compareVersions(r.version, APP_VERSION) === 0), `Add notes for ${APP_VERSION} to src/lib/news.ts`).toBe(true);
  });
  it("are newest first, and none is empty", () => {
    for (let i = 1; i < RELEASES.length; i++) expect(compareVersions(RELEASES[i - 1].version, RELEASES[i].version)).toBeGreaterThan(0);
    for (const r of RELEASES) expect(r.changes.length).toBeGreaterThan(0);
  });
  it("stay hidden until their version", () => {
    expect(releasesUpTo("1.9.0", notes).map((r) => r.version)).toEqual(["1.9.0"]);
    expect(releasesUpTo("1.10.0-rc.1", notes).map((r) => r.version)).toEqual(["1.10.0", "1.9.0"]);
  });
});

describe("compareVersions", () => {
  it("compares numbers, not text, and ignores a trial ending", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareVersions("1.9.0", "2.0.0")).toBeLessThan(0);
    expect(compareVersions("1.10.0-rc.2", "1.10.0")).toBe(0);
  });
});

describe("hasNews", () => {
  it("is true after an update, and false once seen", () => {
    expect(hasNews("1.9.0", "1.10.0", true, notes)).toBe(true);
    expect(hasNews("1.10.0", "1.10.0", true, notes)).toBe(false);
  });
  it("tells someone with data from before this was tracked, but not a new user", () => {
    expect(hasNews(null, "1.10.0", true, notes)).toBe(true);
    expect(hasNews(null, "1.10.0", false, notes)).toBe(false);
  });
  it("is false for an older version, or one without notes", () => {
    expect(hasNews("1.10.0", "1.9.0", true, notes)).toBe(false);
    expect(hasNews("1.9.0", "1.9.1", true, notes)).toBe(false);
  });
});
