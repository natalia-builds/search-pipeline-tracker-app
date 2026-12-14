// Test settings. `.claude/` holds Claude Code worktrees, each a full copy of the
// repository; without this exclusion `npm test` would run their tests too.
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // a11y/ holds Playwright files, run by `npm run test:a11y`.
    exclude: [...configDefaults.exclude, "**/.claude/**", "a11y/**"],
  },
});
