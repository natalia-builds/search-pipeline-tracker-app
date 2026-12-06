// `npm run preview:a11y`: serves the app with a local copy of axe-core, for the accessibility scan in
// docs/accessibility-checks.md. It is a Node script, not a one-line npm script, because `cp` and
// `NAME=value` settings don't work in npm scripts on Windows.
//
// It never touches real data: the server saves to a new temporary folder that is deleted on exit.
// axe is copied into dist/ here, never by `npm run build`, so it is never part of an installer, and it is
// removed again when this stops, so `npm start` (which reuses an existing dist/) doesn't serve it.
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { startServer } from "../server/start.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(root, "dist");

console.log("Building the app...");
const astro = join(root, "node_modules", "astro", "bin", "astro.mjs");
const built = spawnSync(process.execPath, [astro, "build"], { cwd: root, stdio: "inherit" });
if (built.status !== 0) process.exit(built.status ?? 1);

const axeCopy = join(distDir, "axe.min.js");
copyFileSync(join(root, "node_modules", "axe-core", "axe.min.js"), axeCopy);
// Runs on every way out below (Ctrl+C, a failed start), since each ends in process.exit.
process.on("exit", () => rmSync(axeCopy, { force: true }));

const dataDir = mkdtempSync(join(tmpdir(), "spt-a11y-"));
let running;
try {
  running = await startServer({ port: 4400, dataDir, distDir });
} catch (error) {
  rmSync(dataDir, { recursive: true, force: true });
  console.error(
    error.code === "EADDRINUSE"
      ? "Port 4400 is already in use. Stop whatever is using it (maybe an earlier preview:a11y) and try again."
      : `Could not start the preview: ${error.message}`,
  );
  process.exit(1);
}

console.log(`Accessibility preview: http://localhost:${running.port}  (axe is at /axe.min.js)`);
console.log(`Scratch data folder (deleted when this stops): ${dataDir}`);
console.log("Press Ctrl+C to stop.");

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await running.close().catch(() => {});
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
