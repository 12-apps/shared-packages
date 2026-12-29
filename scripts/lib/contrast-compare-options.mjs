// What `scripts/contrast-compare.mjs` was asked for, read and refused when it
// makes no sense: a misread option would read less and still say PASS.
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { statedReasons } from "./contrast-compare-verdict.mjs";
import { STATES } from "./contrast-compare-visit.mjs";

const PLATFORMS = ["web", "native"];

const list = (value) => value.split(",").map((part) => part.trim()).filter(Boolean);
const json = (file) => (file ? JSON.parse(readFileSync(file, "utf8")) : []);

function oneOf(option, given, allowed) {
  const stranger = given.find((one) => !allowed.includes(one));
  if (stranger) throw new Error(`--${option}: no "${stranger}"; there is ${allowed.join(", ")}`);
  if (given.length === 0) throw new Error(`--${option} names nothing`);
  return given;
}

function number(option, value, holds, wanted) {
  const read = Number(value);
  if (!holds(read)) throw new Error(`--${option}: "${value}" is not ${wanted}`);
  return read;
}

export function readOptions(argv, env = process.env) {
  const text = (value) => ({ type: "string", ...(value !== undefined && { default: value }) });
  const { values } = parseArgs({
    args: argv,
    options: {
      a: text(), b: text("."), only: text(""), platform: text(PLATFORMS.join(",")), states: text(STATES.join(",")), text: text(""),
      seeds: text(), known: text(), out: text(join(tmpdir(), "contrast-compare")), workers: text("3"), browser: text(env.CONTRAST_BROWSER ?? ""),
    },
  });
  if (!values.a) throw new Error("--a <ref|dir> is missing");
  const texts = list(values.text).map((one) => number("text", one, (read) => read > 1 && read <= 21, "a contrast between 1 and 21"));
  const known = json(values.known);
  // Refused before anything is read, not after.
  statedReasons(known);
  return {
    ...values,
    only: list(values.only),
    platforms: oneOf("platform", list(values.platform), PLATFORMS),
    states: oneOf("states", list(values.states), STATES),
    themes: themesOf(texts, json(values.seeds)),
    known,
    workers: number("workers", values.workers, (read) => Number.isInteger(read) && read > 0, "a number of browsers"),
  };
}

function themesOf(texts, seeds) {
  const modes = ["light", "dark"];
  const plain = [undefined, ...texts].flatMap((text) => modes.map((mode) => ({ name: text ? `${mode}-${text}` : mode, mode, text })));
  const branded = seeds.flatMap((seed, index) => {
    if (!seed.name || !(seed.primary || seed.secondary)) throw new Error(`--seeds: entry ${index + 1} needs a name and a colour`);
    return modes.map((mode) => {
      const { primary, secondary } = (mode === "dark" && seed.night) || seed;
      return { name: `${seed.name}-${mode}`, mode, primary, secondary };
    });
  });
  return [...plain, ...branded];
}
