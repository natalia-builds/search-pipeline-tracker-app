// Runs the axe scan from docs/accessibility-checks.md on the opening view of each section,
// with sample data, at desktop and phone widths, in light and dark mode.
import { expect, test } from "@playwright/test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../server/start.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const distDir = join(root, "dist");
const axePath = join(root, "node_modules", "axe-core", "axe.min.js");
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

// Start the app on an empty scratch folder and load the sample data once.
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
  await page.getByRole("group", { name: "Try it with sample data:" }).getByRole("button", { name: "Software engineer" }).click();
  await expect(page.locator("#status")).toContainText("Loaded sample data");
  expect((await saved).ok()).toBe(true);
  await page.close();
});

test.afterAll(async () => {
  await close?.();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
});

for (const [setup, viewport, colorScheme] of setups) {
  test.describe(setup, () => {
    test.use({ viewport, colorScheme });

    for (const [hash, heading] of sections) {
      test(`${heading} has no axe violations`, async ({ page }) => {
        await page.goto(`${url}/#${hash}`);
        await expect(page.locator("#work h2").first()).toHaveText(heading);
        await page.addScriptTag({ path: axePath });
        const { violations, incomplete } = await page.evaluate(
          (values) => window.axe.run(document, { runOnly: { type: "tag", values } }),
          tags,
        );

        // "Needs review" items need a person to judge, so they are listed but never fail the check.
        const review = incomplete.map((r) => r.id).join(", ") || "none";
        console.log(`Needs review (${heading}, ${setup}): ${review}`);

        const found = violations.map((v) =>
          [`${v.id}: ${v.help}`, ...v.nodes.map((n) => `  ${n.target.join(" ")}`)].join("\n"),
        );
        expect(violations.length, `axe violations:\n${found.join("\n")}`).toBe(0);
      });
    }
  });
}
