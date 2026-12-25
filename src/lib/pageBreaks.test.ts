import { describe, expect, it } from "vitest";
import { plain, renderMarkdown } from "./markdown";
import { makeResumePdf, resumePages } from "./pdf";

// The texts drawn on each page, in order. The fonts aren't served during tests, so PDFs use the built-in Helvetica.
const pageTexts = async (md: string, limit: number) =>
  (await (await makeResumePdf(md, limit, "/")).blob.text())
    .split("endstream")
    .filter((page) => page.includes(" Tj"))
    .map((page) => [...page.matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]));

const bullets = (n: number) => ["# Pat Lee", "## Experience", ...Array.from({ length: n }, (_, i) => `* Result number ${i + 1}`)].join("\n");
const LONG = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");

describe("where the PDF's pages start", () => {
  it("has no page starts for one page", async () => {
    expect(await resumePages(bullets(5), 1, "/")).toEqual({ pages: 1, fit: true, starts: [] });
  });
  it.each([
    ["no limit", 150, 0, 4, true],
    ["shrunk to fit a limit", 104, 2, 2, true],
    ["too long for its limit", 150, 1, 4, false],
  ])("names the line that starts each page: %s", async (_name, count, limit, pages, fit) => {
    const md = bullets(count);
    const r = await resumePages(md, limit, "/");
    expect(r).toMatchObject({ pages, fit });
    const drawn = await pageTexts(md, limit);
    expect(drawn).toHaveLength(pages);
    expect(r.starts).toHaveLength(pages - 1);
    r.starts.forEach((s, i) => {
      expect(s.partway).toBe(false);
      expect(drawn[i + 1][0]).toBe(plain(md.split("\n")[s.line]).replace(/^\W+/, ""));
    });
  });
  it("says when a page starts partway through a line", async () => {
    // Lengths near a page's worth, so that the long line falls across the page break in at least one.
    const found = [];
    for (let n = 45; n < 60; n++) {
      const md = `${bullets(n)}\n* ${LONG}\n* Last`;
      const [start] = (await resumePages(md, 0, "/")).starts;
      if (start?.partway) {
        found.push(n);
        expect(start.line).toBe(n + 2);
        const [first, second] = await pageTexts(md, 0);
        expect(first.at(-1)).toMatch(/^word0 /);
        expect(second[0]).toMatch(/^word\d+ /);
      }
    }
    expect(found.length).toBeGreaterThan(0);
  });
});

describe("page dividers in the preview", () => {
  const md = "# Pat Lee\n## Experience\n* One\n* Two\n\n* Three";
  it("adds none without page starts", () => {
    expect(renderMarkdown(md, [])).toBe(renderMarkdown(md));
    expect(renderMarkdown(md)).not.toContain("page-break");
  });
  it("puts one before the line that starts a page", () => {
    const html = renderMarkdown(md, [{ line: 3, partway: false }]);
    expect(html).toContain('<li>One</li>\n</ul>\n<p class="page-break"><span>Page 2 starts here</span></p>\n<ul>\n<li>Two</li>');
  });
  it("puts one after a line that a page starts partway through, even the last line", () => {
    expect(renderMarkdown(md, [{ line: 2, partway: true }])).toContain("<li>One</li>\n</ul>\n<p class=\"page-break\"><span>Page 2 starts partway through the line above</span></p>\n<ul>\n<li>Two</li>");
    expect(renderMarkdown(md, [{ line: 5, partway: true }])).toMatch(/<li>Three<\/li>\n<\/ul>\n<p class="page-break"><span>Page 2 starts partway[^\n]*$/);
  });
  it("numbers several pages, including two in one long line", () => {
    const html = renderMarkdown(md, [{ line: 3, partway: true }, { line: 3, partway: true }, { line: 5, partway: false }]);
    expect([...html.matchAll(/Page (\d) starts (\w+)/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(["2 partway", "3 partway", "4 here"]);
  });
});
