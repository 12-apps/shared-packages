// Did this branch change what the ui-tokens gate MEASURES? Only then may a count
// rise above main's: the measure moved, not the code. The files below decide
// what is a finding; the messages, the list of data grounds and the gate's own
// decision do not, and an edit of those opens nothing.
import ts from "typescript";

export const SCANNER_FILES = [
  "scan", "keys", "collect", "relative", "colour", "colour-read", "colour-grounds", "colour-words", "stories",
].map((name) => `scripts/lib/ui-tokens-${name}.mjs`);

const printer = ts.createPrinter({ removeComments: true });
/** The code of a file with its comments and its layout gone: rewording a comment moves no measure. */
const codeOf = (text) => printer.printFile(ts.createSourceFile("scanner.mjs", text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)).replace(/\s+/g, " ");

/**
 * `readMain` and `readHere` answer a file's text, or null when it is not there.
 * A main with NO scanner file is a main that could not be read, not a new
 * scanner: the door stays shut.
 */
export function scannerChanged(readMain, readHere) {
  const pairs = SCANNER_FILES.map((path) => [readMain(path), readHere(path)]);
  if (pairs.every(([main]) => main === null)) return false;
  return pairs.some(([main, here]) => (main === null || here === null ? main !== here : codeOf(main) !== codeOf(here)));
}
