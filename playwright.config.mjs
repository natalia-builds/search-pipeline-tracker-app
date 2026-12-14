// Settings for the automated accessibility check (`npm run test:a11y`). The test file starts
// its own server, so there is no `webServer` setting.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "a11y",
  testMatch: "**/*.a11y.mjs",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
