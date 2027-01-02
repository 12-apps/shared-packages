#!/usr/bin/env node
/**
 * Proves whose import `verify-package-consumers.mjs` excuses, by the path Node
 * names. Both directions cost something: an excuse given to our own output
 * hides the package a consumer cannot load, and one refused to a dependency
 * makes the gate red on something no change here can reach.
 */
import assert from "node:assert/strict";

import { foreignDeepImport } from "./lib/foreign-deep-import.mjs";

/** The error as Node 24 words it: two lines, the importer last. */
const refused = (importer, code = "ERR_UNSUPPORTED_DIR_IMPORT") =>
  Object.assign(
    new Error(
      "Directory import '/tmp/fixture/node_modules/@mui/material/utils' is not supported " +
        `resolving ES modules imported from ${importer}\nDid you mean to import "@mui/material/node/utils/index.js"?`,
    ),
    { code },
  );

const cases = [
  ["a dependency's own file is excused", "/tmp/fixture/node_modules/@mui/icons-material/esm/utils/createSvgIcon.js", "@mui/icons-material"],
  [
    "and still is when npm nests it under one of our packages",
    "/tmp/fixture/node_modules/@12-apps/ui/node_modules/@mui/icons-material/esm/utils/createSvgIcon.js",
    "@mui/icons-material",
  ],
  ["a dependency with no scope is named whole", "/tmp/fixture/node_modules/@12-apps/ui/node_modules/left-pad/index.js", "left-pad"],
  ["our own built output is not", "/tmp/fixture/node_modules/@12-apps/ui/dist/form/Button.mjs", null],
  [
    "nor is it nested under another of our packages",
    "/tmp/fixture/node_modules/@12-apps/mcp/node_modules/@12-apps/ui/dist/form/Button.mjs",
    null,
  ],
  ["nor under a dependency", "/tmp/fixture/node_modules/some-host/node_modules/@12-apps/ui/dist/form/Button.mjs", null],
  ["a file outside any package is not", "/tmp/fixture/app/index.mjs", null],
  [
    "a Windows path reads the same",
    "C:\\fixture\\node_modules\\@12-apps\\ui\\node_modules\\@mui\\icons-material\\esm\\utils\\createSvgIcon.js",
    "@mui\\icons-material",
  ],
  ["our output on a Windows path is not excused", "C:\\fixture\\node_modules\\@12-apps\\ui\\dist\\form\\Button.mjs", null],
];

for (const [label, importer, expected] of cases) {
  assert.equal(foreignDeepImport(refused(importer)), expected, label);
  console.log(`ok - ${label}`);
}

const mui = cases[0][1];
assert.equal(foreignDeepImport(refused(mui, "ERR_MODULE_NOT_FOUND")), null);
console.log("ok - any other error is a failure, whoever it is in");
assert.equal(foreignDeepImport(undefined), null);
console.log("ok - a throw that is not an error is a failure");

console.log(`\nforeign-deep-import selftest: ${cases.length + 2} checks passed`);
