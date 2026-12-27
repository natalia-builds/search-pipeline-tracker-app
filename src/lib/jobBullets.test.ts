import { describe, expect, it } from "vitest";
import { jobBullets, resumeChecks } from "./checks";
import { SAMPLES } from "./sample";
import { exportBackup, normalize, parseBackup } from "./storage";
import { defaultSettings, emptyLibrary, SCHEMA_VERSION, type Settings } from "./types";

const bullets = (n: number) => Array.from({ length: n }, (_, i) => `* Did thing ${i + 1}`).join("\n");
const counts = (md: string) => jobBullets(md).map((j) => [j.name, j.bullets]);
const check = (md: string, settings: Partial<Settings>) => resumeChecks(md, { ...defaultSettings(), ...settings }).slice(1);

const TWO_TITLES = `# Pat Lee
pat@example.com | Springfield
## Skills
* Writing
* Planning
## Experience
### Northwind\t2019 - Present
Senior Engineer\t2022 - Present
${bullets(6)}
Engineer\t2019 - 2022
${bullets(3)}
### Tallgrass Systems
Analyst\t2016 - 2019
${bullets(5)}
## Education
### State University\t2012 - 2016
${bullets(9)}`;

describe("jobBullets", () => {
  it("counts each title at one company on its own, and leaves other sections out", () => {
    expect(counts(TWO_TITLES)).toEqual([["Senior Engineer, Northwind", 6], ["Engineer, Northwind", 3], ["Analyst, Tallgrass Systems", 5]]);
  });
  it("counts the jobs in the three samples", () => {
    const found = SAMPLES.map((s) => jobBullets(s.build(new Date("2026-03-01T12:00:00Z")).versions.at(-1)!.content).map((j) => j.bullets));
    expect(found).toEqual([[5, 1, 4, 2], [5, 4, 2], [5, 3, 2]]);
  });
  it("reads a job with no ### line, with or without a Tab before its dates", () => {
    expect(counts(`# Pat Lee\n## Work history\nEngineer, Northwind Jan 2020 - Present\n${bullets(2)}\n**Analyst**\t2018\n${bullets(1)}`)).toEqual([["Engineer, Northwind", 2], ["Analyst", 1]]);
  });
  it("reads a title on the ### line with the company under it", () => {
    expect(counts(`# Pat Lee\n## Experience\n### Engineer\t2020 - Present\nNorthwind, Springfield\n\n- One\n\n- Two\n  - Part of two`)).toEqual([["Engineer", 3]]);
  });
  it("counts every section when none is named as work", () => {
    expect(counts(`# Pat Lee\n## Career highlights\n* Won a prize\n## Berufserfahrung\n### Northwind\t2020 - 2024\n${bullets(2)}`)).toEqual([["Northwind", 2]]);
  });
  it("finds nothing in a resume with no jobs", () => {
    expect(counts("")).toEqual([]);
    expect(counts(`# Pat Lee\n## Experience\n${bullets(4)}`)).toEqual([]);
  });
});

describe("the bullet limits", () => {
  it("say nothing until one is set", () => {
    expect(check(TWO_TITLES, {})).toEqual([]);
  });
  it("hold the first job to one limit and the rest to the other", () => {
    expect(check(TWO_TITLES, { maxBulletsNewest: 6, maxBulletsEarlier: 5 })).toEqual([{ level: "ok", text: "Bullets under each job are within your limits." }]);
    expect(check(TWO_TITLES, { maxBulletsNewest: 5, maxBulletsEarlier: 5 })).toEqual([{ level: "warn", text: "Senior Engineer, Northwind has 6 bullets. Your limit for your newest job is 5." }]);
    expect(check(TWO_TITLES, { maxBulletsNewest: 6, maxBulletsEarlier: 4 })).toEqual([{ level: "warn", text: "Analyst, Tallgrass Systems has 5 bullets. Your limit for earlier jobs is 4." }]);
    expect(check(TWO_TITLES, { maxBulletsNewest: 1, maxBulletsEarlier: 1 })[0].text).toBe("Senior Engineer, Northwind has 6 bullets. Your limit for your newest job is 1. 2 more jobs are over your limit.");
  });
  it("work one at a time", () => {
    expect(check(TWO_TITLES, { maxBulletsNewest: 6 })[0].level).toBe("ok");
    expect(check(TWO_TITLES, { maxBulletsEarlier: 5 })[0].level).toBe("ok");
    expect(check(TWO_TITLES, { maxBulletsEarlier: 2 })[0].text).toContain("Engineer, Northwind has 3 bullets. Your limit for earlier jobs is 2. 1 more job is");
  });
  it("say so when no job can be found, instead of passing", () => {
    expect(check(`# Pat Lee\n${bullets(12)}`, { maxBulletsNewest: 6 })[0]).toMatchObject({ level: "warn", text: expect.stringContaining("No jobs with bullets found") });
  });
});

describe("saving the bullet limits", () => {
  it("keeps them in a backup", () => {
    const lib = emptyLibrary();
    lib.settings = { ...lib.settings, maxBulletsNewest: 6, maxBulletsEarlier: 4 };
    expect(parseBackup(exportBackup(lib)).settings).toMatchObject({ maxBulletsNewest: 6, maxBulletsEarlier: 4 });
  });
  it("loads data from 1.2.0 with them off, and marks it as the new version", () => {
    const old = normalize({ schema: 1, settings: { name: "Pat Lee", toneWords: ["synergy"] } });
    expect(old.settings).toMatchObject({ name: "Pat Lee", toneWords: ["synergy"], maxBulletsNewest: 0, maxBulletsEarlier: 0 });
    expect(old.schema).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(2);
  });
  it("turns off a limit that isn't a whole number above 0", () => {
    for (const bad of [-1, 2.5, "six", null]) expect(normalize({ settings: { maxBulletsNewest: bad } }).settings.maxBulletsNewest).toBe(0);
  });
});
