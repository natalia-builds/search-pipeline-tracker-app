// `npm run smoke`: starts the app the way people do (`scripts/start.mjs`, the file behind
// `npm start`) and checks that it answers. The unit tests build their own server in code, so
// without this a broken launcher could ship with every test passing.
//
// It uses a free port and an empty scratch data folder, so it never touches real data, then
// stops the server and deletes the folder. It exits with code 1 if any check fails.
// Like `npm start`, it builds dist/ first if there is no build yet.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Long enough for a first build on a slow computer.
const START_TIMEOUT_MS = 180_000;
const STOP_TIMEOUT_MS = 10_000;

/** Asks the computer for a port nobody is using. (`npm start` turns port 0 into 4321, so it can't pick one itself.) */
function freePort() {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

/** Starts `scripts/start.mjs` and waits until it says it is running. */
function startApp(port, dataDir) {
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", join(root, "scripts", "start.mjs")], {
    cwd: root,
    env: { ...process.env, PORT: String(port), SPT_DATA_DIR: dataDir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const exited = new Promise((done) => child.once("exit", (code, signal) => done({ code, signal })));
  const ready = new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`The app didn't say it was running within ${START_TIMEOUT_MS / 1000} seconds.`)), START_TIMEOUT_MS);
    const read = (chunk) => {
      output += chunk;
      if (output.includes("is running at")) {
        clearTimeout(timer);
        done();
      }
    };
    child.stdout.setEncoding("utf8").on("data", read);
    child.stderr.setEncoding("utf8").on("data", read);
    exited.then(({ code, signal }) => {
      clearTimeout(timer);
      fail(new Error(`The app stopped before it was ready (exit code ${code}, signal ${signal}).`));
    });
  });
  return { child, ready, exited, output: () => output };
}

/** Stops the app the way Ctrl+C would, and waits for it to end. Forces it if it doesn't. */
async function stopApp(app) {
  if (app.child.exitCode !== null || app.child.signalCode !== null) return true;
  app.child.kill("SIGTERM");
  const stopped = await Promise.race([app.exited.then(() => true), new Promise((done) => setTimeout(() => done(false), STOP_TIMEOUT_MS))]);
  if (!stopped) {
    app.child.kill("SIGKILL");
    await app.exited;
  }
  return stopped;
}

const failures = [];
function check(name, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? `: ${detail}` : ""}`);
  if (!ok) failures.push(name);
}

const dataDir = mkdtempSync(join(tmpdir(), "spt-smoke-"));
let app;
try {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  console.log(`Starting the app on port ${port} with an empty data folder...`);
  app = startApp(port, dataDir);
  await app.ready;

  // 1. The page itself.
  const page = await fetch(`${base}/`);
  const html = await page.text();
  check("GET / returns the page", page.status === 200 && /<html/i.test(html), `status ${page.status}`);

  // 2. A new data folder starts with no library.
  const api = `${base}/api/library`;
  const headers = { "X-SPT": "1", "Content-Type": "application/json" };
  const empty = await fetch(api, { headers });
  const emptyBody = await empty.json();
  check("GET /api/library starts empty", empty.status === 200 && emptyBody.rev === 0 && emptyBody.library === null, `status ${empty.status}, body ${JSON.stringify(emptyBody)}`);

  // 3. A save is stored and read back. The server only requires a numeric `schema`.
  const library = { schema: 1, smoke: "made-up test data" };
  const put = await fetch(api, { method: "PUT", headers, body: JSON.stringify({ baseRev: 0, library }) });
  const putBody = await put.json();
  check("PUT /api/library saves", put.status === 200 && putBody.rev === 1, `status ${put.status}, body ${JSON.stringify(putBody)}`);
  const back = await fetch(api, { headers });
  const backBody = await back.json();
  check("GET /api/library reads the save back", back.status === 200 && backBody.rev === 1 && isDeepStrictEqual(backBody.library, library), `status ${back.status}, body ${JSON.stringify(backBody)}`);

  // 4. The security check: a request without the app's header is refused.
  const bare = await fetch(api);
  await bare.body?.cancel();
  check("A request without the X-SPT header gets 403", bare.status === 403, `status ${bare.status}`);

  // 5. Stopping it the way Ctrl+C does works, and nothing answers on the port afterwards.
  const stopped = await stopApp(app);
  check("The app stops when asked", stopped, `it had to be forced after ${STOP_TIMEOUT_MS / 1000} seconds`);
  const stillUp = await fetch(`${base}/`).then(
    () => true,
    () => false,
  );
  check("Nothing is listening on the port afterwards", !stillUp);
} catch (e) {
  check("The smoke test ran to the end", false, e.message);
} finally {
  if (app) {
    await stopApp(app);
    if (failures.length) console.log(`\nWhat the app printed:\n${app.output().trim() || "(nothing)"}`);
  }
  // On Windows the database file can stay locked for a moment after the server stops.
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  check("The scratch data folder is removed", !existsSync(dataDir), dataDir);
}

if (failures.length) {
  console.log(`\nSmoke test failed: ${failures.length} check${failures.length === 1 ? "" : "s"} failed.`);
  process.exit(1);
}
console.log("\nSmoke test passed.");
