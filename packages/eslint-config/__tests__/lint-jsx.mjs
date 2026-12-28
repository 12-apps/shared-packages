import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { ESLint as ESLint9 } from "eslint";
import { ESLint as ESLint10 } from "eslint-10";

const VERSIONS = { 9: ESLint9, 10: ESLint10 };

/** Lints `source` through one of the package's own exports, on one ESLint major. */
export async function lintJsx({ major, entry, exportName, source }) {
  const ESLint = VERSIONS[major];
  const { [exportName]: config } = await import(`@12-apps/eslint-config/${entry}`);
  const eslint = new ESLint({
    cwd: dirname(dirname(fileURLToPath(import.meta.url))),
    overrideConfigFile: true,
    overrideConfig: config,
  });
  const [{ messages }] = await eslint.lintText(source, { filePath: "list.tsx" });
  return { version: ESLint.version, messages };
}
