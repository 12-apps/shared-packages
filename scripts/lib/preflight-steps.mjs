/**
 * What `pnpm preflight` must run (PROT-952): the selective tests and every
 * static gate CI's `Quality / Static Gates` job runs on a pull request, so a
 * delivery sees locally what that job would refuse. PROT-949 ran its own pick
 * of `quality:*` scripts, without `quality:knip`, and CI refused one unused
 * export a round later.
 *
 * Pure: the script's text in, what is wrong with it out.
 */

/** `pnpm <name>` for each: the selective tests, then the Quality job's gates as the repo's own scripts. */
export const PREFLIGHT_STEPS = ["test:changed", "quality:quarantine", "quality:complexity", "quality:knip", "quality:dup", "quality:flakiness"];

/**
 * @param {string | undefined} script the root package.json's `preflight` script
 * @returns {string[]} one line per defect; empty when every step runs and a red one stops the chain
 */
export function preflightDefects(script) {
  if (typeof script !== "string" || script.trim() === "") return ["package.json has no `preflight` script"];
  const commands = script.split("&&").map((command) => command.trim());
  const defects = PREFLIGHT_STEPS.filter((step) => !commands.includes(`pnpm ${step}`)).map((step) => `\`preflight\` does not run \`pnpm ${step}\``);
  // `a || b`, `a; b` and `a | b` go on after a red step, or hide its exit code.
  if (/\|\||;|\|/.test(script)) defects.push("`preflight` joins commands with something other than `&&`: a red step must stop it");
  return defects;
}
