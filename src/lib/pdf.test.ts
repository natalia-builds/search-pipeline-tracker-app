import { describe, expect, it } from "vitest";
import { makeResumePdf } from "./pdf";
import { SAMPLES } from "./sample";
import { normalize } from "./storage";

// A resume with a given number of jobs, so the length can be controlled.
const resume = (jobs: number) =>
  ["# Pat Lee", "pat@example.com | 555.010.0100", "## Experience"]
    .concat(
      Array.from({ length: jobs }, (_, i) =>
        [`### Company ${i + 1}`, `Product Manager\t20${10 + i} - 20${11 + i}`, "* Led a project that grew revenue by **20%** across three regions", "* Managed a team of designers and engineers through two launches"].join("\n"),
      ),
    )
    .join("\n");

// The fonts aren't served during tests, so PDFs use the built-in Helvetica.
describe("PDF page limit", () => {
  it("leaves a resume that already fits alone", async () => {
    const r = await makeResumePdf(resume(2), 1, "/");
    expect(r).toMatchObject({ pages: 1, fit: true });
  });
  it.each(SAMPLES)("keeps the $label sample resume on one page under the default limit", async (sample) => {
    const lib = sample.build();
    const md = lib.versions.find((v) => v.id === lib.currentVersion)!.content;
    expect(await makeResumePdf(md, 1, "/")).toMatchObject({ pages: 1, fit: true });
  });
  it("shrinks a slightly long resume to fit the limit", async () => {
    const md = resume(11);
    const full = await makeResumePdf(md, 0, "/");
    expect(full.pages).toBe(2); // Make sure the test resume really is a bit over one page.
    expect(await makeResumePdf(md, 1, "/")).toMatchObject({ pages: 1, fit: true });
  });
  it("fits a longer resume within a two-page limit", async () => {
    const md = resume(22);
    expect((await makeResumePdf(md, 0, "/")).pages).toBe(3);
    expect(await makeResumePdf(md, 2, "/")).toMatchObject({ pages: 2, fit: true });
  });
  it("says so when the resume can't fit at a readable size", async () => {
    const r = await makeResumePdf(resume(30), 1, "/");
    expect(r.fit).toBe(false);
    expect(r.pages).toBeGreaterThan(1);
  });
  it("uses as many pages as needed with no limit", async () => {
    expect(await makeResumePdf(resume(30), 0, "/")).toMatchObject({ fit: true });
  });
});

describe("page limit setting", () => {
  it("defaults to one page for older data and rejects odd values", () => {
    expect(normalize({}).settings.pageLimit).toBe(1);
    expect(normalize({ settings: { pageLimit: 2 } }).settings.pageLimit).toBe(2);
    expect(normalize({ settings: { pageLimit: 0 } }).settings.pageLimit).toBe(0);
    expect(normalize({ settings: { pageLimit: 1.5 } }).settings.pageLimit).toBe(1);
    expect(normalize({ settings: { pageLimit: 99 } }).settings.pageLimit).toBe(1);
  });
});

// jsPDF writes an uncompressed PDF, so each drawn text and its x position can be read back.
const texts = async (md: string) => {
  const t = await (await makeResumePdf(md, 0, "/")).blob.text();
  return [...t.matchAll(/([\d.]+) ([\d.]+) Td\s*\((.*?)\) Tj/g)].map((m) => ({ text: m[3], x: Number(m[1]) }));
};

describe("PDF heading with a Tab", () => {
  it("draws the company at the left and its dates at the right, lined up with a row's dates", async () => {
    const list = await texts("# Pat Lee\n## Experience\n### Acme Corp\t2019 - 2024\nProduct Manager\t2019 - 2024\n* Led a launch");
    expect(list.find((t) => t.text === "Acme Corp")?.x).toBe(48);
    expect(list.some((t) => t.text.includes("Acme Corp 2019"))).toBe(false);
    const dates = list.filter((t) => t.text === "2019 - 2024");
    expect(dates).toHaveLength(2);
    expect(dates[0].x).toBe(dates[1].x);
  });
  it("leaves a heading without a Tab as it was", async () => {
    const list = await texts("# Pat Lee\n## Experience\n### Acme Corp\n* Led a launch");
    expect(list.find((t) => t.text === "Acme Corp")?.x).toBe(48);
  });
});

// Each drawn text with the font and size it was drawn in. In tests the PDF uses Helvetica: F1 is regular, F2 is bold.
const fonts = async (md: string) => {
  const t = await (await makeResumePdf(md, 0, "/")).blob.text();
  let font = "";
  const out: { text: string; font: string }[] = [];
  for (const m of t.matchAll(/\/(F\d+) ([\d.]+) Tf|\((.*?)\) Tj/g)) {
    if (m[1]) font = `${m[1]} ${m[2]}`;
    else out.push({ text: m[3], font });
  }
  return out;
};

describe("PDF job titles and company lines", () => {
  it("draws the text before a Tab in bold and the company line one size larger", async () => {
    const list = await fonts(
      "# Pat Lee\n## Experience\n### Acme Corp\nProduct Manager\t2019 - 2024\n* Led a launch\n## Education\nState University\tB.A. Economics",
    );
    const font = (text: string) => list.find((t) => t.text === text)?.font;
    expect(font("Product Manager")).toBe("F2 10.5");
    expect(font("State University")).toBe("F2 10.5");
    expect(font("Acme Corp")).toBe("F2 12");
    expect(font("2019 - 2024")).toBe("F1 9.5");
    expect(font("Led a launch")).toBe("F1 9.8");
  });
});

describe("PDF italics", () => {
  it("draws *text*, _text_ and ***text*** in italic and bold italic, and removes marks elsewhere", async () => {
    const md = [
      "# *Pat* Lee",
      "## Publications",
      "* *Nature* paper",
      "* ***Bold italic*** entry",
      "* _Journal_ entry",
      "## Experience",
      "### *Acme* Corp",
      "*Lead* Engineer\t*2019* - 2024",
    ].join("\n");
    const list = await fonts(md);
    const font = (text: string) => list.find((t) => t.text.trim() === text)?.font.split(" ")[0];
    expect(font("Nature")).toBe("F3");
    expect(font("Journal")).toBe("F3");
    expect(font("Bold italic")).toBe("F4");
    expect(font("paper")).toBe("F1");
    expect(font("Acme Corp")).toBe("F2");
    expect(font("Lead")).toBe("F4");
    expect(font("Engineer")).toBe("F2");
    expect(list.some((t) => /[*_]/.test(t.text))).toBe(false);
  });
});

// The texts drawn on each page, in order.
const pageTexts = async (md: string) => {
  const t = await (await makeResumePdf(md, 0, "/")).blob.text();
  return t
    .split("endstream")
    .filter((page) => page.includes(" Tj"))
    .map((page) => [...page.matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]));
};

describe("PDF heading at the bottom of a page", () => {
  it("moves the dates to the next page together with the company name", async () => {
    const md = [
      "# Pat Lee",
      "## Summary",
      "## Experience",
      ...Array(35).fill("* Led a launch"),
      ...Array(8).fill("Plain line"),
      "### Acme Corp\t2019 - 2024",
      "* Shipped it",
    ].join("\n");
    const pages = await pageTexts(md);
    expect(pages).toHaveLength(2);
    expect(pages[0].at(-1)).toBe("Plain line");
    expect(pages[1]).toEqual(["2019 - 2024", "Acme Corp", "Shipped it"]);
  });
});
