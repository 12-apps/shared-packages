import { compileFunction } from 'node:vm';

import ts from 'typescript';

/**
 * The first `tsx` example of a component's `.md`, run as a reader would paste
 * it, so the page cannot say what the piece does not do. `pages` is the `.md`
 * by its path, as `import.meta.glob` with `?raw` gives it; `modules` answers
 * the example's imports, by the specifier each is written with.
 */
export function docExample(pages: Record<string, string>, modules: Record<string, object>): Record<string, unknown> {
  const [file, page] = Object.entries(pages)[0] ?? ['no page', ''];
  const source = /```tsx\n([\s\S]*?)```/.exec(page)?.[1];
  if (!source) throw new Error(`${file} has no tsx example`);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const exported: Record<string, unknown> = {};
  const answer = (name: string): object => {
    const found = modules[name];
    if (!found) throw new Error(`${file} imports ${name}, which the test does not give`);
    return found;
  };
  compileFunction(outputText, ['exports', 'require'])(exported, answer);
  return exported;
}
