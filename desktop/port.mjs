// The port the desktop window's server uses. The page keeps unsaved drafts and small choices in the
// browser's storage, which belongs to one address, port included. On a new port every time, they
// would be lost whenever the app is closed.
import { startServer } from "../server/start.mjs";

/** Below the range systems hand out as "any free port", so another program is unlikely to be given it. */
export const USUAL_PORT = 14321;

/** Starts the server on the usual port, or on any free one if something else is using it. */
export async function startOnUsualPort(options, port = USUAL_PORT) {
  try {
    return await startServer({ ...options, port });
  } catch (e) {
    if (e?.code !== "EADDRINUSE" && e?.code !== "EACCES") throw e;
    return startServer({ ...options, port: 0 });
  }
}
