import { describe, expect, it } from "vitest";
import { applicationFlags, headlineChecks, resumeChecks, topOfRange, untabbedDateLines } from "./checks";
import { lineDiff, wordDiff } from "./diff";
import { boldedMetrics, esc, plain, renderMarkdown, wordCount } from "./markdown";
import { SAMPLES } from "./sample";
import { filledLibrary } from "./testLibrary";
import { exportBackup, loadLibrary, normalize, parseBackup, saveLibrary, STORAGE_KEY, type KeyValueStore } from "./storage";
import { defaultSettings, emptyLibrary, isActive, STATUSES, type Application, type Settings } from "./types";

const settings = (over: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), ...over });
const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe("markdown", () => {
  const body = (line: string) => renderMarkdown("# Pat\n" + line);
  it("shows italics for *text* and _text_", () => {
    expect(body("*Nature*, 2021")).toContain("<em>Nature</em>, 2021");
    expect(body("_Journal of Applied Things_, vol. 3")).toContain("<em>Journal of Applied Things</em>, vol. 3");
    expect(body("Smith, J. (2021). *Title of the work*. Publisher.")).toContain("Smith, J. (2021). <em>Title of the work</em>. Publisher.");
    expect(body("* *Nature* paper")).toContain("<li><em>Nature</em> paper</li>");
  });
  it("shows bold italic and italics inside bold", () => {
    expect(body("***Bold italic title***")).toContain("<strong><em>Bold italic title</em></strong>");
    expect(body("**bold with _italic_ inside**")).toContain("<strong>bold with <em>italic</em> inside</strong>");
  });
  it("leaves marks inside words, lone and unmatched marks alone", () => {
    for (const line of ["Revenue grew 40%*", "5 * 3 = 15", "2*3*4", "first_last@example.com", "snake_case_name and __init__", "price *in USD", "C++ and a*b"]) {
      expect(body(line)).not.toContain("<em>");
    }
  });
  it("removes italic marks in the company line and dates", () => {
    const html = body("Lead\t*2019* - 2024");
    expect(html).toContain("2019 - 2024");
    expect(html).not.toContain("<em>");
    expect(body("### *Acme* Corp")).toContain('<h4 class="co">Acme Corp</h4>');
  });
  it("removes all marks from the plain-text copy", () => {
    const md = "* *Nature* and ***Bold*** and _x_";
    expect(plain(md)).toBe("- Nature and Bold and x");
    expect(wordCount(md)).toBe(6);
  });
  it("escapes HTML so pasted text can't run code", () => {
    expect(renderMarkdown("# Name\n<script>alert(1)</script>")).not.toContain("<script>");
    expect(esc(`<a href="x">`)).toBe("&lt;a href=&quot;x&quot;&gt;");
  });
  it("renders the name, headings, bullets and bold", () => {
    const html = renderMarkdown("# Pat Lee\n## Experience\n### Acme\n* Grew revenue **40%**");
    expect(html).toContain('<p class="name">Pat Lee</p>');
    expect(html).toContain('<h3 class="sec">Experience</h3>');
    expect(html).toContain('<h4 class="co">Acme</h4>');
    expect(html).toContain("<li>Grew revenue <strong>40%</strong></li>");
  });
  it("moves the dates on a company heading with a Tab to the right", () => {
    const dated = '<h4 class="co dated"><span>Acme Corp</span> <span class="r">2019 - 2024</span></h4>';
    expect(renderMarkdown("# Pat Lee\n## Experience\n### Acme Corp\t2019 - 2024")).toContain(dated);
    expect(renderMarkdown("# Pat Lee\n## Experience\n### **Acme Corp**\t**2019 - 2024**")).toContain(dated);
    expect(renderMarkdown("# Pat Lee\n## Experience\n### Acme Corp")).toContain('<h4 class="co">Acme Corp</h4>');
    expect(renderMarkdown("# Pat Lee\n## Experience\t2019")).not.toContain("dated");
    expect(plain("### Acme Corp\t2019 - 2024")).toBe("Acme Corp  |  2019 - 2024");
  });
  it("makes plain text without Markdown marks", () => {
    expect(plain("## Skills\n* **SQL**, [site](https://x.com)\nTitle\t2020")).toBe("Skills\n- SQL, site\nTitle  |  2020");
  });
  it("counts words and finds bolded numbers", () => {
    expect(wordCount("* one **two** three")).toBe(4);
    expect(boldedMetrics("**40%** and **$2M** and **Leadership**")).toEqual(["40%", "$2M"]);
  });
});

describe("diff", () => {
  it("counts added and removed lines and says nothing for identical text", () => {
    const d = lineDiff("a\nb\nc", "a\nB\nc");
    expect(d.add).toBe(1);
    expect(d.del).toBe(1);
    expect(lineDiff("same", "same").html).toBe("");
  });
  it("marks word changes", () => {
    expect(wordDiff("Senior PM", "Lead PM")).toBe("<del>Senior</del><ins>Lead</ins> PM");
  });
});

describe("resume checks", () => {
  it("runs only the date-format check when settings are empty", () => {
    const res = resumeChecks("8 years in product", settings({ toneWords: [], flagDashes: false }));
    expect(res).toEqual([{ level: "ok", text: "Dates have a Tab before them." }]);
  });
  it("warns about a line with spaces before its dates, naming it and counting the rest", () => {
    const s = settings({ toneWords: [], flagDashes: false });
    const tail = "has no Tab before its dates. Put one there so they line up on the right, or choose Tidy pasted text.";
    const two = resumeChecks("Senior PM   2021 - Present\nPM   2019 - 2021", s)[0];
    expect(two.level).toBe("warn");
    expect(two.text).toBe(`"Senior PM 2021 - Present" ${tail} 1 more line like this.`);
    expect(resumeChecks("Senior PM   2021 - Present", s)[0].text).toBe(`"Senior PM 2021 - Present" ${tail}`);
    const three = resumeChecks("A   2021 - 2022\nB   2021 - 2022\nC   2021 - 2022", s)[0];
    expect(three.text.endsWith("2 more lines like this.")).toBe(true);
  });
  it.each(["Manager (Contract)04/18 - 09/22", "Manager (Contract) 04/18 - 09/22", "Manager2019 - 2021", "### Acme (Books)02/14 - Present"])("warns about dates with no Tab: %s", (line) => {
    expect(resumeChecks(line, settings({ toneWords: [], flagDashes: false }))[0].level).toBe("warn");
  });
  it("shortens a long line named in the warning to 60 characters", () => {
    const long = `${"Very long job title ".repeat(6)}2019 - 2021`;
    const text = resumeChecks(long, settings({ toneWords: [], flagDashes: false }))[0].text;
    expect(text.startsWith(`"${"Very long job title ".repeat(6).slice(0, 60)}…"`)).toBe(true);
  });
  it("flags dashes, missing phrases and tone words", () => {
    const res = resumeChecks("I am passionate — truly", settings({ mustInclude: ["Acme"], flagDashes: true, toneWords: ["passionate"] }));
    expect(res.map((r) => r.level)).toEqual(["ok", "fail", "fail", "warn"]);
  });
  it("starts with no dash check and no words to avoid", () => {
    expect(defaultSettings().toneWords).toEqual([]);
    expect(defaultSettings().flagDashes).toBe(false);
    expect(resumeChecks("I am passionate — truly", defaultSettings())).toEqual([{ level: "ok", text: "Dates have a Tab before them." }]);
  });
  it("keeps saved dash and words-to-avoid choices", () => {
    const s = normalize({ settings: { toneWords: ["synergy"], flagDashes: true } }).settings;
    expect(s.toneWords).toEqual(["synergy"]);
    expect(s.flagDashes).toBe(true);
  });
  it("checks experience years against settings, matching the longest area first", () => {
    const s = settings({ experienceClaims: [{ area: "product", years: 12 }, { area: "product leadership", years: 8 }] });
    expect(resumeChecks("12+ years in product and 8+ years in product leadership", s).at(-1)?.level).toBe("ok");
    const bad = resumeChecks("10+ years in product leadership", s).at(-1)!;
    expect(bad.level).toBe("fail");
    expect(bad.text).toContain("10 in product leadership (yours: 8)");
  });
  it("flags team sizes that aren't in settings", () => {
    expect(resumeChecks("Led 6 direct reports", settings({ teamSizes: [3, 5] })).at(-1)?.level).toBe("warn");
    expect(resumeChecks("Led 5 direct reports", settings({ teamSizes: [3, 5] })).at(-1)?.level).toBe("ok");
  });
  it("treats regex characters in settings as plain text", () => {
    expect(() => resumeChecks("C++ dev", settings({ mustInclude: ["C++"], toneWords: ["a.b"] }))).not.toThrow();
  });
});

describe("untabbedDateLines", () => {
  const caught = [
    "Senior Product Manager   2021 - Present",
    "Senior PM Jan 2021 - Present",
    "Senior PM 01/2021 - 12/2023",
    "Product Manager 2019 to 2021",
    "Product Manager 2019-2021",
    "### Acme Corp 2019 - 2024",
  ];
  it.each(caught)("catches %j", (line) => {
    expect(untabbedDateLines(line)).toHaveLength(1);
  });
  const notCaught = [
    "Senior Product Manager\t2021 - Present",
    "### Acme Corp\t2019 - 2024",
    "* Led a launch 2019 - 2021",
    "- Led a launch 2019 - 2021",
    "## Experience 2019 - 2024",
    "# Pat Lee 2019 - 2024",
    "AWS Certified Solutions Architect 2022",
    "Published in Nature, 2021",
    "Software engineer focused on payments since 2019",
    "",
  ];
  it.each(notCaught)("does not catch %j", (line) => {
    expect(untabbedDateLines(line)).toEqual([]);
  });
  it("cleans each caught line and keeps their order", () => {
    expect(untabbedDateLines("### **Acme Corp** 2019 - 2024\r\nSome text\r\nPM   2015 - 2018")).toEqual(["Acme Corp 2019 - 2024", "PM 2015 - 2018"]);
  });
});

describe("headline checks", () => {
  it("counts characters against LinkedIn's limit", () => {
    expect(headlineChecks("x".repeat(221), settings(), null)[0].level).toBe("fail");
    expect(headlineChecks("x".repeat(220), settings(), null)[0].level).toBe("ok");
  });
  it("warns when a figure isn't on the current resume", () => {
    const res = headlineChecks("Cut costs 31%", settings(), { label: "v2", content: "* Cut costs **30%**" });
    expect(res.some((r) => r.level === "warn" && r.text.includes("31%"))).toBe(true);
  });
});

describe("application flags", () => {
  const app = (over: Partial<Application>): Application => ({
    id: "a", company: "X", role: "PM", status: "Applied", appliedOn: "", versionId: "", setup: "Remote", base: "$150K - $180K",
    bonus: "Unknown", nextStep: "", nextDate: "", contact: "", url: "", notes: "", createdAt: "", updatedAt: "", ...over,
  });
  it("reads the top of a pay range", () => {
    expect(topOfRange("$150K - $180K")).toBe(180000);
    expect(topOfRange("150,000-175,000")).toBe(175000);
    expect(topOfRange("competitive")).toBeNull();
  });
  it("only flags low pay when a floor is set", () => {
    expect(applicationFlags(app({}), settings(), "2026-01-01")).toEqual([]);
    expect(applicationFlags(app({}), settings({ payFloor: 200000 }), "2026-01-01")).toEqual(["Pay tops out under $200K"]);
  });
  it("flags overdue next steps, but not for roles that have ended", () => {
    expect(applicationFlags(app({ nextDate: "2025-12-31" }), settings(), "2026-01-01")).toContain("Next step overdue");
    for (const status of ["Rejected", "Withdrawn", "Closed", "Offer"] as const) {
      expect(applicationFlags(app({ nextDate: "2025-12-31", status }), settings(), "2026-01-01")).toEqual([]);
    }
  });
  it("counts only roles that haven't ended as active", () => {
    for (const status of ["Interested", "Applied", "Screening", "Interviewing", "Offer"] as const) expect(isActive(status)).toBe(true);
    for (const status of ["Rejected", "Withdrawn", "Closed"] as const) expect(isActive(status)).toBe(false);
  });
});

describe("sample list", () => {
  it("has unique ids, engineer first", () => {
    const ids = SAMPLES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[0]).toBe("engineer");
    expect(ids).toContain("product");
    expect(SAMPLES.map((s) => s.id)).toEqual(["engineer", "product", "success"]);
  });
});

describe("made-up dates follow the local calendar", () => {
  // The app's today() is the local date. Late in the evening west of UTC the
  // UTC date is already tomorrow, so the samples must date by the local calendar too.
  it("still shows a next step as overdue at 10pm in Los Angeles", () => {
    const savedTZ = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      const now = new Date("2026-03-02T06:00:00Z"); // 10pm on 1 March in Los Angeles
      expect(now.getTimezoneOffset()).toBeGreaterThan(0);
      const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      expect(localToday).toBe("2026-03-01");
      const lib = filledLibrary(now);
      const flags = lib.applications.flatMap((a) => applicationFlags(a, lib.settings, localToday));
      expect(flags).toContain("Next step overdue");
    } finally {
      if (savedTZ === undefined) delete process.env.TZ;
      else process.env.TZ = savedTZ;
    }
  });
});

describe("engineer sample with two roles at one company", () => {
  it("shows the company dates and both Meridian Cloud roles", () => {
    const lib = SAMPLES[0].build(new Date("2026-03-01T12:00:00Z"));
    const html = renderMarkdown(lib.versions.find((v) => v.id === lib.currentVersion)!.content);
    expect(html).toContain('<h4 class="co dated"><span>Meridian Cloud</span> <span class="r">2021 - Present</span></h4>');
    expect(html).toContain('<div class="row"><span>Software Engineer II</span><span class="r">2021 - 2023</span></div>');
  });
});

describe.each(SAMPLES)("sample data: $label", (sample) => {
  const lib = sample.build(new Date("2026-03-01T12:00:00Z"));
  const current = lib.versions.find((v) => v.id === lib.currentVersion)!;
  it("passes its own resume checks in every version, so each check is shown passing on purpose", () => {
    for (const v of lib.versions) {
      const checks = resumeChecks(v.content, lib.settings);
      expect(checks.length).toBeGreaterThan(0);
      expect(checks.filter((c) => c.level !== "ok")).toEqual([]);
    }
  });
  it("fills in a resume and its checks, and nothing else", () => {
    expect(current.content).toContain("# ");
    expect([lib.applications, lib.contacts, lib.headlines]).toEqual([[], [], []]);
    expect([lib.currentHeadline, lib.settings.location, lib.settings.payFloor]).toEqual([emptyLibrary().currentHeadline, emptyLibrary().settings.location, emptyLibrary().settings.payFloor]);
  });
  it("gives the comparison several kinds of change between v1 and v2", () => {
    const d = lineDiff(lib.versions[0].content, lib.versions[1].content);
    // Reworded lines (added and removed) plus one wholly new bullet.
    expect(d.add).toBeGreaterThan(d.del);
    expect(d.del).toBeGreaterThanOrEqual(3);
  });
});

describe("the filled-in library the tests use", () => {
  const lib = filledLibrary(new Date("2026-03-01T12:00:00Z"));
  it("has a headline that matches the current resume", () => {
    const current = lib.versions.find((v) => v.id === lib.currentVersion)!;
    const text = lib.headlines.find((h) => h.id === lib.currentHeadline)!.text;
    expect(headlineChecks(text, lib.settings, { label: current.label, content: current.content }).filter((c) => c.level !== "ok")).toEqual([]);
  });
  it("shows the pay, setup and overdue flags and keeps every stage valid", () => {
    const flags = lib.applications.flatMap((a) => applicationFlags(a, lib.settings, "2026-03-01"));
    expect(flags.some((f) => f.startsWith("Pay tops out under"))).toBe(true);
    expect(flags).toContain("Requires relocation");
    expect(flags).toContain("Next step overdue");
    expect(lib.applications.every((a) => (STATUSES as readonly string[]).includes(a.status))).toBe(true);
  });
});

describe("storage and backups", () => {
  it("starts empty when nothing is saved", () => {
    const r = loadLibrary(memoryStore());
    expect(r.error).toBeNull();
    expect(r.library).toEqual(emptyLibrary());
  });
  it("saves and loads the same library", () => {
    const store = memoryStore();
    const lib = filledLibrary(new Date("2026-03-01T12:00:00Z"));
    expect(saveLibrary(store, lib)).toBeNull();
    expect(loadLibrary(store).library).toEqual(lib);
  });
  it("keeps the raw text and reports an error when saved data is broken", () => {
    const store = memoryStore();
    store.setItem(STORAGE_KEY, "{not json");
    const r = loadLibrary(store);
    expect(r.error).toMatch(/couldn't be read/);
    expect(r.raw).toBe("{not json");
  });
  it("reports a full browser instead of crashing", () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    expect(saveLibrary(full, emptyLibrary())).toMatch(/storage is full/);
  });
  it("round-trips a backup file", () => {
    const lib = filledLibrary(new Date("2026-03-01T12:00:00Z"));
    expect(parseBackup(exportBackup(lib))).toEqual(lib);
  });
  it("restores a backup that already has duplicate version names, unchanged", () => {
    // Older data could hold two versions or headlines with the same name. The new-name check
    // only applies when saving, so restoring must keep all of them and their names as they were.
    const lib = emptyLibrary();
    const at = "2026-03-01T12:00:00.000Z";
    lib.versions = [
      { id: "a", n: 1, label: "v1", note: "", content: "first", createdAt: at },
      { id: "b", n: 2, label: "v1", note: "", content: "second", createdAt: at },
    ];
    lib.currentVersion = "b";
    lib.headlines = [
      { id: "h1", n: 1, label: "v1", text: "one", note: "", createdAt: at },
      { id: "h2", n: 2, label: "V1", text: "two", note: "", createdAt: at },
    ];
    lib.currentHeadline = "h2";
    const restored = parseBackup(exportBackup(lib));
    expect(restored.versions.map((v) => v.label)).toEqual(["v1", "v1"]);
    expect(restored.headlines.map((h) => h.label)).toEqual(["v1", "V1"]);
    expect(restored).toEqual(lib);
  });
  it("keeps every application stage through a backup, and older backups still load", () => {
    const lib = emptyLibrary();
    const template = filledLibrary(new Date("2026-03-01T12:00:00Z")).applications[0];
    lib.applications = STATUSES.map((status, i) => ({ ...template, id: `a-${i}`, status }));
    expect(parseBackup(exportBackup(lib)).applications.map((a) => a.status)).toEqual([...STATUSES]);
    // A backup made before Rejected and Withdrawn existed only used the older stages.
    const old = normalize({ applications: [{ id: "a", status: "Closed" }, { id: "b", status: "Offer" }] });
    expect(old.applications.map((a) => a.status)).toEqual(["Closed", "Offer"]);
  });
  it("rejects files that aren't backups", () => {
    expect(() => parseBackup("hello")).toThrow(/isn't a backup/);
    expect(() => parseBackup(JSON.stringify({ versions: [] }))).toThrow(/isn't a backup/);
  });
  it("rejects backups from a newer version of the app", () => {
    expect(() => parseBackup(JSON.stringify({ app: "search-pipeline-and-tracker", schema: 99 }))).toThrow(/newer version/);
  });
  it("fills in missing fields and drops broken entries", () => {
    const lib = normalize({ versions: [{ id: "v1", content: "x" }, { content: "no id" }, "junk"], currentVersion: "gone", settings: { payFloor: "abc" } });
    expect(lib.versions).toHaveLength(1);
    expect(lib.versions[0].label).toBe("");
    expect(lib.currentVersion).toBeNull();
    expect(lib.settings.payFloor).toBe(0);
    expect(lib.settings.toneWords).toEqual(defaultSettings().toneWords);
  });
});
