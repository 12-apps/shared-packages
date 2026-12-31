/**
 * Every entry ships COMPILED: a host calls the server half from a Node process,
 * and Node refuses to strip types below `node_modules`.
 *
 * `splitting: true` keeps one copy of what two entries share (the wire contract,
 * the client calls), and keeps the screens out of each other's entry.
 *
 * No `keepNames`: nothing reads a function's name, and it adds a call per
 * function that every browser downloads and runs.
 */
import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    token: "src/token.ts",
    manifest: "src/manifest.ts",
    "manifest-server": "src/manifest-server.ts",
    "client/tick": "src/client/tick.ts",
    "client/box": "src/client/box.tsx",
    "client/account-setting": "src/client/account-setting.tsx",
    "client/unsubscribe-page": "src/client/unsubscribe-page.tsx",
  },
  format: ["esm"],
  dts: true,
  splitting: true,
  sourcemap: true,
  clean: false,
});
