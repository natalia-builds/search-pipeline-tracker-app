// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer } from "../server/start.mjs";
import { startOnUsualPort } from "./port.mjs";

describe("startOnUsualPort", () => {
  let dir;
  let running;
  const options = () => ({ dataDir: join(dir, "data"), distDir: join(dir, "dist") });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "spt-port-"));
    running = [];
  });
  afterEach(async () => {
    for (const r of running) await r.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const keep = (r) => (running.push(r), r);

  // A port that was free a moment ago stands in for the usual one, so the test never clashes with a running app.
  const freePort = async () => {
    const r = await startServer({ dataDir: join(dir, "probe"), distDir: join(dir, "dist") });
    await r.close();
    return r.port;
  };

  it("uses the same port every time", async () => {
    const port = await freePort();
    const first = await startOnUsualPort(options(), port);
    expect(first.port).toBe(port);
    await first.close();
    expect(keep(await startOnUsualPort(options(), port)).port).toBe(port);
  });

  it("uses another free port when that one is taken", async () => {
    const other = keep(await startServer({ dataDir: join(dir, "other"), distDir: join(dir, "dist") }));
    const r = keep(await startOnUsualPort(options(), other.port));
    expect(r.port).not.toBe(other.port);
    const res = await fetch(`http://127.0.0.1:${r.port}/api/library`, { headers: { "X-SPT": "1" } });
    expect(res.status).toBe(200);
  });
});
