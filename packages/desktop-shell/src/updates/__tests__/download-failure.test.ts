import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { settleDownload } from "../index";
import { createUpdateManager, type UpdateManager, type UpdateState, type UpdaterPort } from "../manager";

/**
 * A download that fails after the check has answered.
 *
 * `electron-updater` tells the same failure twice: an `error` event, then a
 * rejection of the `downloadPromise` inside the check's result. A rejection
 * nobody handles is filed by `startCrashReporting` as a crash, so these cases
 * watch the process itself rather than the manager's own answer.
 */

const VERSION = "0.1.1853";

/** What reached the process as an unhandled rejection, in place of vitest's own listener. */
const unhandled: unknown[] = [];
const collect = (reason: unknown): void => void unhandled.push(reason);
let runnerListeners: NodeJS.UnhandledRejectionListener[] = [];

beforeEach(() => {
  unhandled.length = 0;
  runnerListeners = process.listeners("unhandledRejection");
  process.removeAllListeners("unhandledRejection");
  process.on("unhandledRejection", collect);
});

afterEach(() => {
  process.removeAllListeners("unhandledRejection");
  for (const listener of runnerListeners) process.on("unhandledRejection", listener);
});

/** Node announces an unhandled rejection once the microtasks have drained. */
async function drained(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

interface Rig {
  api: UpdateManager;
  states: UpdateState[];
  /** The updater's own `checkForUpdates`. */
  check: Mock<UpdaterPort["checkForUpdates"]>;
  emit: (event: string, payload?: { version?: string }) => void;
}

/** A manager over an updater whose check answers `result`, after announcing a version when `announces`. */
function rig(result: () => unknown, announces = true): Rig {
  const listeners = new Map<string, (payload: { version?: string }) => void>();
  const emit: Rig["emit"] = (event, payload) => listeners.get(event)?.(payload ?? {});
  const states: UpdateState[] = [];
  const check = vi.fn<UpdaterPort["checkForUpdates"]>(() => {
    if (announces) emit("update-available", { version: VERSION });
    return Promise.resolve(result());
  });
  const updater: UpdaterPort = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    requestHeaders: null,
    setFeedURL: () => undefined,
    checkForUpdates: check,
    quitAndInstall: () => undefined,
    on: (event, listener) => void listeners.set(event, listener),
  };
  const api = createUpdateManager({
    updater,
    platform: "win32",
    settings: () => ({ feedUrl: "https://example.com/feed", autoUpdate: true }),
    onState: (state) => states.push(state),
    timers: { set: () => ({}), clear: () => undefined },
  });
  return { api, states, check, emit };
}

/** As the library does it: the `error` event first, then the rejection. */
function failingDownload(error: Error): Rig {
  const run: Rig = rig(() => ({
    downloadPromise: Promise.resolve().then(() => {
      run.emit("error");
      throw error;
    }),
  }));
  return run;
}

describe("a download the connection cut", () => {
  it.each([
    "net::ERR_HTTP2_PROTOCOL_ERROR",
    "net::ERR_CONNECTION_RESET",
    "net::ERR_INTERNET_DISCONNECTED",
    "Request timed out",
    "Request has been aborted by the server",
  ])("is a failed state and never an unhandled rejection: %s", async (message) => {
    const run = failingDownload(new Error(message));

    await run.api.check();
    await drained();

    expect(unhandled).toEqual([]);
    // One `failed`, straight after `downloading`: what a host's retry watches for.
    expect(run.states).toEqual([
      { kind: "checking" },
      { kind: "downloading", version: VERSION, percent: null },
      { kind: "failed" },
    ]);
  });

  it("recognises a socket error by its code", async () => {
    const run = failingDownload(Object.assign(new Error("read failed"), { code: "ECONNRESET" }));

    await run.api.check();
    await drained();

    expect(unhandled).toEqual([]);
    expect(run.api.state).toEqual({ kind: "failed" });
  });

  it("can be asked for again", async () => {
    const run = failingDownload(new Error("net::ERR_CONNECTION_RESET"));
    await run.api.check();
    await drained();

    await run.api.check();
    await drained();

    expect(run.check).toHaveBeenCalledTimes(2);
    expect(unhandled).toEqual([]);
  });
});

describe("a download that failed for any other reason", () => {
  it.each([
    ["a bad checksum", Object.assign(new Error("sha512 checksum mismatch"), { code: "ERR_CHECKSUM_MISMATCH" })],
    ["a full disk", Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" })],
    ["a refusing server", new Error('Cannot download "https://example.com/app.exe", status 403: Forbidden')],
    ["a bad certificate", new Error("net::ERR_CERT_DATE_INVALID")],
  ])("still reaches the crash reports, once: %s", async (_name, error) => {
    const run = failingDownload(error);

    await run.api.check();
    await drained();

    expect(unhandled).toEqual([error]);
    expect(run.states.filter((state) => state.kind === "failed")).toHaveLength(1);
  });
});

describe("a check with no failed download", () => {
  it.each([
    ["a disabled updater", null],
    ["nothing", undefined],
    ["a result with no download", { isUpdateAvailable: false }],
    ["a download that was not started", { downloadPromise: null }],
  ])("is safe when the updater answers %s", async (_name, result) => {
    const run = rig(() => result, false);

    await expect(run.api.check()).resolves.toBeUndefined();
    await drained();

    expect(unhandled).toEqual([]);
    expect(run.states).toEqual([{ kind: "checking" }]);
  });

  it("is quiet about a cancelled download, which the library rejects with no error event", async () => {
    const run = rig(() => ({
      cancellationToken: { cancelled: true },
      downloadPromise: Promise.reject(new Error("cancelled")),
    }));

    await run.api.check();
    await drained();

    expect(unhandled).toEqual([]);
    expect(run.states.map((state) => state.kind)).toEqual(["checking", "downloading"]);
  });

  it("answers without waiting for the download to end", async () => {
    const finish = vi.fn();
    const run = rig(() => ({ downloadPromise: new Promise(() => undefined).then(finish) }));

    await run.api.check();

    expect(run.api.state).toEqual({ kind: "downloading", version: VERSION, percent: null });
    expect(finish).not.toHaveBeenCalled();
  });
});

describe("a host that asks the updater itself", () => {
  it("ends a lost connection there", async () => {
    settleDownload({ downloadPromise: Promise.reject(new Error("net::ERR_CONNECTION_RESET")) });
    await drained();

    expect(unhandled).toEqual([]);
  });

  it("throws a wrong checksum on, once", async () => {
    const error = Object.assign(new Error("sha512 checksum mismatch"), { code: "ERR_CHECKSUM_MISMATCH" });
    settleDownload({ downloadPromise: Promise.reject(error) });
    await drained();

    expect(unhandled).toEqual([error]);
  });
});
