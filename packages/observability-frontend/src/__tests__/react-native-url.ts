import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import flowRemoveTypes from "flow-remove-types";
import ts from "typescript";

/**
 * The `URL` class a React Native app really has, compiled from the
 * `react-native` this package installs. Its file is Flow and imports a native
 * module, so it cannot simply be imported: the types are stripped, and the
 * blob module (which only `createObjectURL` reads) is absent.
 */
export function reactNativeUrl(): typeof URL {
  const root = dirname(createRequire(import.meta.url).resolve("react-native/package.json"));
  const searchParams = evaluate(join(root, "Libraries/Blob/URLSearchParams.js"), {});
  const { URL: NativeUrl } = evaluate(join(root, "Libraries/Blob/URL.js"), {
    "./NativeBlobModule": { __esModule: true, default: null },
    "./URLSearchParams": searchParams,
  });
  return NativeUrl as typeof URL;
}

function evaluate(file: string, modules: Record<string, unknown>): Record<string, unknown> {
  // eslint-disable-next-line test-flakiness/no-unmocked-fs -- the installed class is what the test is about
  const plain = flowRemoveTypes(readFileSync(file, "utf8"), { all: true }).toString();
  const { outputText } = ts.transpileModule(plain, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const module = { exports: {} as Record<string, unknown> };
  const load = (name: string): unknown => {
    if (name in modules) return modules[name];
    throw new Error(`${file} now imports ${name}: give it here`);
  };
  new Function("module", "exports", "require", outputText)(module, module.exports, load);
  return module.exports;
}
