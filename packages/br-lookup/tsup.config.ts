/**
 * The entry ships COMPILED: a host calls this from a Node process, and Node
 * refuses to strip types below `node_modules`.
 */
import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts" },
  format: ["esm"],
  dts: true,
  splitting: false,
  keepNames: true,
  sourcemap: true,
  clean: false,
});
