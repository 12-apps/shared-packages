import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { build, type Options } from "tsup";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * tsup's `keepNames` writes a `__name(fn, "fn")` call after every function. The
 * files still behave the same, so nothing else here would go red.
 *
 * The package's real `tsup.config.ts` runs, into a temporary directory and
 * without the declarations. Every emitted file is read, not only `client/`: a
 * screen also loads the chunks it shares with the server's entries.
 */

const root = process.cwd();
const out = mkdtempSync(join(tmpdir(), "consent-dist-"));

/** Every emitted JavaScript file, as a path under the output directory. */
function emitted(): string[] {
  // The files the build just wrote are what is under test.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  return readdirSync(out, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".js"));
}

describe("the build output", () => {
  beforeAll(async () => {
    const configPath = join(root, "tsup.config.ts");
    const { default: config } = (await import(/* @vite-ignore */ configPath)) as { default: Options };
    await build({ ...config, config: false, outDir: out, dts: false, silent: true });
  }, 60_000);

  // The temporary directory this file made for the build.
  // eslint-disable-next-line test-flakiness/no-unmocked-fs
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("holds no name call in any file a browser loads", () => {
    const files = emitted();
    // eslint-disable-next-line test-flakiness/no-unmocked-fs
    const named = files.filter((file) => readFileSync(join(out, file), "utf8").includes("__name"));

    expect(files).toEqual(
      expect.arrayContaining([
        "client/account-setting.js",
        "client/box.js",
        "client/tick.js",
        "client/unsubscribe-page.js",
      ]),
    );
    expect(named).toEqual([]);
  });
});
