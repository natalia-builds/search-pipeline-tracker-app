// Runs the axe scan from docs/accessibility-checks.md on the opening view of each section,
// with sample data, at desktop and phone widths, in light and dark mode.
import { expect, test } from "@playwright/test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../server/start.mjs";
import { filledLibrary } from "../src/lib/testLibrary.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const distDir = join(root, "dist");
const axePath = join(root, "node_modules", "axe-core", "axe.min.js");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
// A trial version such as 1.2.0-rc.1 counts as 1.2.0, as in src/lib/news.ts.
const release = version.split("-")[0];
// The versions that have notes in src/lib/news.ts, up to this one. Node can't import that file, so it is read as text.
const noted = [...readFileSync(join(root, "src", "lib", "news.ts"), "utf8").matchAll(/version: "([\d.]+)"/g)]
  .map((match) => match[1])
  .filter((v) => v.localeCompare(release, undefined, { numeric: true }) <= 0);
// The same rule sets as the scan by hand.
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const sections = [
  ["resume", "Resume"],
  ["apps", "Applications"],
  ["contacts", "Contacts"],
  ["headline", "LinkedIn headline"],
  ["settings", "Settings and backup"],
];

const desktop = { width: 1280, height: 800 };
const phone = { width: 375, height: 812 };
const setups = [
  ["desktop light", desktop, "light"],
  ["desktop dark", desktop, "dark"],
  ["phone light", phone, "light"],
  ["phone dark", phone, "dark"],
];

let dataDir;
let close;
let url;

// Start the app on an empty scratch folder and load the sample resume, then fill in every section once.
test.beforeAll(async ({ browser }) => {
  if (!existsSync(join(distDir, "index.html"))) {
    throw new Error("dist/index.html is missing. Run `npm run build` first.");
  }
  dataDir = mkdtempSync(join(tmpdir(), "spt-a11y-"));
  const server = await startServer({ port: 0, dataDir, distDir });
  close = server.close;
  url = `http://127.0.0.1:${server.port}`;

  const page = await browser.newPage();
  await page.goto(`${url}/`);
  // The app saves in the background, so wait for the save too, not only the message.
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/library") && r.request().method() === "PUT");
  await page.getByRole("group", { name: "Try it with a sample resume:" }).getByRole("button", { name: "Software engineer" }).click();
  await expect(page.locator("#status")).toContainText("Loaded a sample resume");
  expect((await saved).ok()).toBe(true);
  // The sample leaves these empty, so the scans of the other sections need the tests' own entries.
  for (const id of ["apps", "contacts", "headline"]) await expect(page.locator(`#nav [data-section="${id}"]`)).toContainText("not started");
  const headers = { "X-SPT": "1" };
  const { rev } = await (await page.request.get(`${url}/api/library`, { headers })).json();
  const filled = await page.request.put(`${url}/api/library`, { headers, data: { baseRev: rev, library: filledLibrary() } });
  expect(filled.ok()).toBe(true);
  await page.close();
});

test.afterAll(async () => {
  await close?.();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
});

// Runs the axe scan on the page as it is now and fails on any violation.
async function expectNoAxeViolations(page, label) {
  await page.addScriptTag({ path: axePath });
  const { violations, incomplete } = await page.evaluate(
    (values) => window.axe.run(document, { runOnly: { type: "tag", values } }),
    tags,
  );

  // "Needs review" items need a person to judge, so they are listed but never fail the check.
  const review = incomplete.map((r) => r.id).join(", ") || "none";
  console.log(`Needs review (${label}): ${review}`);

  const found = violations.map((v) =>
    [`${v.id}: ${v.help}`, ...v.nodes.map((n) => `  ${n.target.join(" ")}`)].join("\n"),
  );
  expect(violations.length, `axe violations:\n${found.join("\n")}`).toBe(0);
}

for (const [setup, viewport, colorScheme] of setups) {
  test.describe(setup, () => {
    test.use({ viewport, colorScheme });

    test("Edit from this asks before it replaces an unsaved draft", async ({ page }) => {
      const replace = page.getByRole("button", { name: "Replace my draft" });
      const keep = page.getByRole("button", { name: "Keep my draft" });
      const edit = page.getByRole("button", { name: "Edit from this", exact: true });
      const openHistory = {
        resume: () => page.locator('.tab[data-tab="history"]').click(),
        headline: async () => {},
      };
      for (const [section, editor] of [["resume", "#ed"], ["headline", "#hlEd"]]) {
        await page.goto(`${url}/#${section}`);
        await page.reload();
        // With no unsaved draft, it opens the editor at once.
        await openHistory[section]();
        await edit.last().press("Enter");
        const saved = await page.locator(editor).inputValue();
        await page.locator(editor).fill("An invented draft");

        await openHistory[section]();
        await edit.last().press("Enter");
        await expect(keep).toBeFocused();
        await expect(keep).toHaveAccessibleDescription(/^You have an unsaved draft\. Editing from .+ replaces it\.$/);
        await expectNoAxeViolations(page, `Edit from this, asking, ${section}, ${setup}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

        await keep.press("Enter");
        await expect(replace).toHaveCount(0);
        await expect(edit.last()).toBeFocused();
        if (section === "resume") await page.locator('.tab[data-tab="edit"]').click();
        await expect(page.locator(editor)).toHaveValue("An invented draft");

        await openHistory[section]();
        await edit.last().press("Enter");
        await replace.press("Enter");
        await expect(page.locator(editor)).toHaveValue(saved);
        await expect(page.locator(editor)).toBeFocused();
      }
    });

    test("Discard draft appears while typing, and can be undone", async ({ page }) => {
      await page.goto(`${url}/#resume`);
      await page.locator('.tab[data-tab="edit"]').click();
      const editor = page.locator("#ed");
      const discard = page.getByRole("button", { name: "Discard draft" });
      const undo = page.getByRole("button", { name: "Undo discard" });
      const saved = await editor.inputValue();
      await expect(discard).toHaveCount(0);

      await editor.press("End");
      await editor.pressSequentially(" extra");
      const draft = await editor.inputValue();
      expect(draft).not.toBe(saved);
      await expect(discard).toBeVisible();
      await expect(editor).toBeFocused();
      await expect(page.locator("#vSaveHint")).toContainText("Unsaved draft based on");
      await expectNoAxeViolations(page, `Edit with an unsaved draft, ${setup}`);

      await discard.press("Enter");
      await expect(editor).toHaveValue(saved);
      await expect(undo).toBeFocused();
      await expect(page.locator("#status")).toContainText("Draft discarded");
      await undo.press("Enter");
      await expect(editor).toHaveValue(draft);
      await expect(discard).toBeFocused();

      await discard.press("Enter");
      await editor.press("End");
      await editor.pressSequentially("x");
      await expect(undo).toHaveCount(0);
      await editor.press("Backspace");
      await expect(editor).toHaveValue(saved);
      await expect(discard).toHaveCount(0);
    });

    for (const [hash, heading] of sections) {
      test(`${heading} has no axe violations`, async ({ page }) => {
        await page.goto(`${url}/#${hash}`);
        await expect(page.locator("#work h2").first()).toHaveText(heading);
        await expectNoAxeViolations(page, `${heading}, ${setup}`);
      });
    }

    test("Resume Edit tab: draft preview follows typing and has no axe violations", async ({ page }) => {
      const openEdit = () => page.getByRole("group", { name: "Resume views" }).getByRole("button", { name: "Edit" }).click();
      await page.goto(`${url}/#resume`);
      await openEdit();
      const editor = page.locator("#ed");
      const sheet = page.locator("#draftSheet");
      await expect(sheet).toBeVisible();
      await expect(sheet).toContainText("Jordan Rivera");

      const middle = await editor.evaluate((el) => {
        const at = Math.floor(el.value.length / 2);
        el.focus();
        el.setSelectionRange(at, at);
        return at;
      });
      await page.keyboard.type("Zebra");
      await expect(sheet).toContainText("Zebra");
      await expect(editor).toBeFocused();
      expect(await editor.evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([middle + 5, middle + 5]);

      await page.locator("#vNote").fill("Kept while hidden");
      await page.getByRole("button", { name: "Hide draft preview" }).click();
      await expect(page.locator("#draftPreview")).toBeHidden();
      await expect(page.locator("#vNote")).toHaveValue("Kept while hidden");

      await page.reload();
      await openEdit();
      await expect(page.locator("#draftPreview")).toBeHidden();
      await page.getByRole("button", { name: "Show draft preview" }).click();
      await expect(page.locator("#draftPreview")).toBeVisible();
      await expect(sheet).toContainText("Zebra");

      // Scrolled to the end of the page, the preview must not cover the checks below it.
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const [preview, checks] = [await page.locator("#draftPreview").boundingBox(), await page.locator("#liveSide").boundingBox()];
      expect(preview.y + preview.height).toBeLessThanOrEqual(checks.y);

      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume Edit tab, ${setup}`);
    });

    test("Resume Edit tab: draft page breaks follow typing and have no axe violations", async ({ page }) => {
      const editor = page.locator("#ed");
      const preview = page.locator("#draftPreview");
      const sheet = page.locator("#draftSheet");
      const count = page.locator("#draftPageCount");
      const breaks = sheet.locator(".page-break");
      const bullets = Array.from({ length: 150 }, (_, i) => `* Invented result number ${i + 1}`);

      await page.goto(`${url}/#resume`);
      await page.getByRole("group", { name: "Resume views" }).getByRole("button", { name: "Edit" }).click();
      await expect(preview).toBeVisible();
      await editor.fill(["# Pat Lee", "## Experience", ...bullets].join("\n"));
      // The count may also say the text is too long for the page limit, so read the number of pages from either wording.
      await expect(count).toHaveText(/the PDF is \d+ pages\b/i);
      const total = Number((await count.textContent()).match(/the PDF is (\d+)/i)[1]);
      expect(total).toBeGreaterThan(2);
      await expect(breaks).toHaveCount(total - 1);

      if (viewport === desktop) {
        expect(await preview.evaluate((el) => (el.scrollTop = 200))).toBe(200);
      }
      const middle = await editor.evaluate((el) => {
        const at = el.value.indexOf("\n", Math.floor(el.value.length / 2));
        el.focus();
        el.setSelectionRange(at, at);
        return at;
      });
      await page.keyboard.type("Zebra");
      await expect(sheet).toContainText("Zebra");
      await expect(editor).toBeFocused();
      expect(await editor.evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([middle + 5, middle + 5]);
      await expect(breaks).toHaveCount(total - 1);
      if (viewport === desktop) expect(await preview.evaluate((el) => el.scrollTop)).toBe(200);

      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume Edit tab with page breaks, ${setup}`);

      await editor.fill("# Pat Lee\n## Experience\n* One invented result");
      await expect(count).toHaveText("The PDF is 1 page.");
      await expect(breaks).toHaveCount(0);
    });

    test("Resume PDF downloads: the example and a version download, and focus stays on the button", async ({ page }) => {
      const openTab = (name) => page.getByRole("group", { name: "Resume views" }).getByRole("button", { name }).click();
      // Starts waiting for the download before the key press, so it can't be missed.
      const pressForDownload = async (button) => {
        await button.focus();
        const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
        return download.suggestedFilename();
      };

      await page.goto(`${url}/#resume`);
      await openTab("Edit");
      await page.getByRole("button", { name: "Show formatting help" }).click();
      await page.locator("#vNote").fill("Kept after the download");
      const example = page.getByRole("button", { name: "Download example as PDF" });
      expect(await pressForDownload(example)).toBe("formatting-example.pdf");
      await expect(page.locator("#status")).toContainText("PDF downloaded (1 page).");
      await expect(example).toBeFocused();
      await expect(example).toBeEnabled();
      await expect(page.locator("#vNote")).toHaveValue("Kept after the download");

      await openTab("Preview");
      const version = page.getByRole("button", { name: "Download PDF" });
      expect(await pressForDownload(version)).toMatch(/ Resume .+\.pdf$/);
      await expect(version).toBeFocused();
    });

    test("Resume Edit tab: formatting help takes the preview's place and has no axe violations", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
      await page.goto(`${url}/#resume`);
      await page.getByRole("group", { name: "Resume views" }).getByRole("button", { name: "Edit" }).click();
      const editor = page.locator("#ed");
      const help = page.locator("#formatHelp");
      const preview = page.locator("#draftPreview");
      const toggle = page.locator('[data-act="formathelp"]');
      const back = page.getByRole("button", { name: "Back to the editor" });
      // The editor has text, so the preview is shown first.
      await expect(preview).toBeVisible();
      await expect(help).toBeHidden();

      await page.locator("#vNote").fill("Kept beside the help");
      await page.getByRole("button", { name: "Show formatting help" }).click();
      await expect(help).toBeVisible();
      await expect(preview).toBeHidden();
      await expect(page.locator("#vNote")).toHaveValue("Kept beside the help");

      if (viewport === phone) {
        await expect(help).toBeFocused();
        const top = (await help.boundingBox()).y;
        expect(top).toBeGreaterThanOrEqual(0);
        expect(top).toBeLessThan(viewport.height);
        await back.first().click();
        await expect(editor).toBeFocused();
      } else {
        await expect(page.locator('[data-act="toeditor"]')).toHaveCount(2);
        await expect(back).toHaveCount(0);
        await expect(toggle).toBeFocused();
      }

      // Scrolled to the end of the page, the help must not cover the checks below it.
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const [panel, checks] = [await help.boundingBox(), await page.locator("#liveSide").boundingBox()];
      expect(panel.y + panel.height).toBeLessThanOrEqual(checks.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume Edit tab with formatting help, ${setup}`);

      // The ways to bring in a resume come before the table of marks.
      const parts = await help.locator("p > strong:first-child, table.marks").evaluateAll((els) => els.map((el) => (el.tagName === "TABLE" ? "table of marks" : el.textContent)));
      expect(parts.slice(0, 4)).toEqual(["With an AI tool:", "From Google Docs:", "From Word or a PDF:", "table of marks"]);

      const copyInstructions = page.getByRole("button", { name: "Copy instructions for an AI tool" });
      await copyInstructions.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#status")).toHaveText("Copied.");
      await expect(copyInstructions).toBeFocused();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/My resume:\n$/);

      await page.getByRole("button", { name: "Hide formatting help" }).click();
      await expect(preview).toBeVisible();
      await expect(help).toBeHidden();

      // Emptying and refilling the editor doesn't switch the panel.
      await page.getByRole("button", { name: "Show formatting help" }).click();
      await editor.fill("");
      await editor.pressSequentially("# Jordan Rivera");
      await expect(help).toBeVisible();
      await expect(preview).toBeHidden();
    });

    // The long version and the page limit saved below would show up in other tests, so put the library back.
    let libraryBefore;
    test.afterEach(async ({ request }) => {
      if (!libraryBefore) return;
      const headers = { "X-SPT": "1" };
      const now = await (await request.get(`${url}/api/library`, { headers })).json();
      const restored = await request.put(`${url}/api/library`, { headers, data: { baseRev: now.rev, library: libraryBefore } });
      expect(restored.ok()).toBe(true);
      libraryBefore = undefined;
    });

    test("Resume Preview tab: page count and page breaks have no axe violations", async ({ page, request }) => {
      libraryBefore = (await (await request.get(`${url}/api/library`, { headers: { "X-SPT": "1" } })).json()).library;
      // The app saves in the background, so wait for each save before going on.
      const saved = () => page.waitForResponse((r) => r.url().endsWith("/api/library") && r.request().method() === "PUT");
      const count = page.locator("#pageCount");
      const breaks = page.locator(".sheet .page-break");
      const limit = page.locator("#pageLimit");
      const bullets = Array.from({ length: 150 }, (_, i) => `* Invented result number ${i + 1}`);

      await page.goto(`${url}/#resume`);
      await page.getByRole("group", { name: "Resume views" }).getByRole("button", { name: "Edit" }).click();
      await page.locator("#ed").fill(["# Pat Lee", "## Experience", ...bullets].join("\n"));
      await page.locator("#vLabel").fill("Several pages");
      await Promise.all([saved(), page.getByRole("button", { name: "Save version" }).click()]);

      await limit.focus();
      await Promise.all([saved(), limit.selectOption("0")]);
      await expect(count).toHaveText(/^The PDF is \d+ pages\.$/);
      const total = Number((await count.textContent()).match(/\d+/)[0]);
      expect(total).toBeGreaterThan(2);
      await expect(breaks).toHaveCount(total - 1);
      await expect(breaks.first()).toHaveText("Page 2 starts here");
      await expect(limit).toBeFocused();

      await Promise.all([saved(), limit.selectOption("1")]);
      await expect(count).toContainText("Too long for 1 page");
      await expect(breaks).toHaveCount(total - 1);
      await expect(limit).toBeFocused();

      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume Preview tab with page breaks, ${setup}`);
    });

    test("Set-up markers and the getting-started list have no axe violations", async ({ page, request }) => {
      const headers = { "X-SPT": "1" };
      const nav = page.locator("#nav");
      const resumeButton = nav.locator('[data-section="resume"]');
      const list = page.locator("#gettingStarted");
      const openTab = (name) => page.getByRole("group", { name: "Resume views" }).getByRole("button", { name }).click();
      // The app saves in the background, so wait for each save before going on.
      const saved = () => page.waitForResponse((r) => r.url().endsWith("/api/library") && r.request().method() === "PUT");
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

      // The finished sample has no markers and no list.
      await page.goto(`${url}/#resume`);
      await expect(page.locator("#work h2")).toHaveText("Resume");
      await expect(nav.locator(".mark")).toHaveCount(0);
      await expect(list).toHaveCount(0);

      // Start from an empty library. The afterEach above puts the sample back.
      const now = await (await request.get(`${url}/api/library`, { headers })).json();
      libraryBefore = now.library;
      const emptied = await request.put(`${url}/api/library`, { headers, data: { baseRev: now.rev, library: { schema: now.library.schema } } });
      expect(emptied.ok()).toBe(true);
      await page.reload();

      await expect(nav.locator("[data-section]")).toHaveCount(5);
      for (const button of await nav.locator("[data-section]").all()) await expect(button).toContainText("not started");
      await expect(list.getByRole("listitem")).toHaveCount(3);
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Getting started list, ${setup}`);

      // With no resume yet there are no tabs, so the welcome screen's button opens the editor.
      await page.getByRole("button", { name: "Paste your resume" }).click();
      await expect(list).toHaveCount(0);
      await page.locator("#ed").fill("# Pat Lee\n## Experience\n### Engineer, Invented Co    2020 - 2022\n* One invented result");
      await Promise.all([saved(), page.getByRole("button", { name: "Save version" }).click()]);
      await expect(resumeButton).toContainText("needs attention");
      await expect(page.locator(".attention")).toHaveText("Needs attention: 1 check needs a look.");
      await expect(list).toBeVisible();
      await openTab("Edit");
      await expect(page.locator("#ed")).toBeVisible();
      await expect(list).toHaveCount(0);
      await openTab("Preview");

      await list.getByRole("button", { name: "Hide set-up reminders" }).click();
      await expect(list).toHaveCount(0);
      await expect(nav).not.toContainText("not started");
      await expect(resumeButton).toContainText("needs attention");
      await expect(page.locator("#work h2")).toBeFocused();
      await page.reload();
      await expect(page.locator("#work h2")).toHaveText("Resume");
      await expect(resumeButton).toContainText("needs attention");
      await expect(nav).not.toContainText("not started");
      await expect(list).toHaveCount(0);

      await nav.locator('[data-section="settings"]').click();
      const name = page.locator("#sName");
      await name.fill("Typed but not saved");
      const reminders = page.getByRole("button", { name: /set-up reminders/ });
      await expect(reminders).toHaveText("Show set-up reminders");
      await reminders.click();
      await expect(reminders).toHaveText("Hide set-up reminders");
      await expect(reminders).toBeFocused();
      await expect(name).toHaveValue("Typed but not saved");
      await expect(nav.locator('[data-section="apps"]')).toContainText("not started");
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Settings with set-up reminders, ${setup}`);
    });

    test("Bullet limits in Settings have no axe violations", async ({ page }) => {
      const newest = page.getByLabel("Most bullets under your newest job");
      const earlier = page.getByLabel("Most bullets under each earlier job");
      const save = page.getByRole("button", { name: "Save settings" });
      const saved = () => page.waitForResponse((r) => r.url().endsWith("/api/library") && r.request().method() === "PUT");
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

      await page.goto(`${url}/#settings`);
      await newest.fill("six");
      await earlier.fill("0");
      await earlier.press("Enter");
      for (const field of [newest, earlier]) {
        await expect(field).toHaveAttribute("aria-invalid", "true");
        await expect(field).toHaveAccessibleDescription(/use a whole number above 0/);
      }
      await expect(newest).toHaveValue("six");
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Settings with bullet limit errors, ${setup}`);

      // The engineer sample has 5 bullets under its newest job.
      await newest.fill("4");
      await earlier.fill("");
      await Promise.all([saved(), save.click()]);
      await page.goto(`${url}/#resume`);
      await page.reload();
      await expect(page.locator("#work")).toContainText("Your limit for your newest job is 4.");
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume over its bullet limit, ${setup}`);

      await page.goto(`${url}/#settings`);
      await expect(newest).toHaveValue("4");
      await newest.fill("");
      await Promise.all([saved(), save.click()]);
    });

    test("Advice for words to avoid has no axe violations", async ({ page }) => {
      const words = page.getByLabel("Words to avoid");
      const save = page.getByRole("button", { name: "Save settings" });
      const saved = () => page.waitForResponse((r) => r.url().endsWith("/api/library") && r.request().method() === "PUT");
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

      await page.goto(`${url}/#settings`);
      const before = await words.inputValue();
      await words.fill(": use led or built");
      await save.click();
      await expect(words).toHaveAttribute("aria-invalid", "true");
      await expect(words).toHaveAccessibleDescription(/add a word before the colon/);
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Settings with a words to avoid error, ${setup}`);

      // Both words are in the engineer sample.
      await words.fill("Kafka: say what you built, not the tool\nTerraform");
      await Promise.all([saved(), save.click()]);
      await page.goto(`${url}/#resume`);
      await page.reload();
      await expect(page.locator("#work")).toContainText('Replace "kafka": say what you built, not the tool.');
      await expect(page.locator("#work")).toContainText("Words to replace: terraform.");
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume with advice in its checks, ${setup}`);

      await page.goto(`${url}/#settings`);
      await expect(words).toHaveValue("Kafka: say what you built, not the tool\nTerraform");
      await words.fill(before);
      await Promise.all([saved(), save.click()]);
    });

    test("Update note and What's new have no axe violations", async ({ page }) => {
      const note = page.locator("#banners").getByText(`Updated to version ${release}.`);
      const seeNews = page.getByRole("button", { name: "See what's new" });
      const heading = page.getByRole("heading", { name: "What's new" });
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

      // Saved data with no record of a version, as for anyone updating from 1.1.0.
      await page.goto(`${url}/#resume`);
      await expect(note).toBeVisible();
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Update note, ${setup}`);
      await seeNews.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#work h2")).toHaveText("Settings and backup");
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport();
      await expect(note).toHaveCount(0);

      await page.reload();
      await expect(page.locator("#work h2")).toHaveText("Settings and backup");
      await expect(heading).toBeVisible();
      await expect(note).toHaveCount(0);

      // Which earlier versions there are depends on the version in package.json, and there may be none.
      const earlier = page.locator("#work details", { hasText: "Earlier versions" });
      const older = noted.slice(1);
      await expect(earlier).toHaveCount(older.length ? 1 : 0);
      if (older.length) {
        await expect(earlier).not.toHaveAttribute("open");
        await earlier.locator("summary").focus();
        await page.keyboard.press("Enter");
        for (const v of older) await expect(earlier.getByRole("heading", { name: `Version ${v}` })).toBeVisible();
      }
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Settings with What's new, ${setup}`);

      // An older version last seen: the note is back, and dismissing it leaves the editor alone.
      await page.evaluate(() => localStorage.setItem("spt.seenVersion", "0.0.1"));
      await page.goto(`${url}/#resume`);
      await page.reload();
      await expect(note).toBeVisible();
      await page.getByRole("group", { name: "Resume views" }).getByRole("button", { name: "Edit" }).click();
      const editor = page.locator("#ed");
      await editor.fill("# Pat Lee\nTyped before dismissing");
      expect(await sideways()).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page, `Resume Edit tab with update note, ${setup}`);
      await page.getByRole("button", { name: "Dismiss the update note" }).focus();
      await page.keyboard.press("Enter");
      await expect(note).toHaveCount(0);
      await expect(editor).toHaveValue("# Pat Lee\nTyped before dismissing");
      await expect(page.locator("#work h2")).toBeFocused();

      await page.reload();
      await expect(page.locator("#work h2")).toHaveText("Resume");
      await expect(note).toHaveCount(0);
    });
  });
}
