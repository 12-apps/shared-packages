// What `scripts/contrast-gate.mjs` asks of one scene: every word and icon a
// reader can see holds the number its theme declares. Pure.
import { minimumFor, TOLERANCE } from "./contrast-compare-verdict.mjs";

/** Each reading with its verdict: `ok`, `fails`, `off` (under the number, but disabled) or `unread`. */
export function hold(read, declared) {
  return read.map((item) => {
    const { kind, tag, name, off, problem, ink, ground, ratio, look, on = ground, stated } = item;
    const minimum = minimumFor(item, declared);
    if (problem) return { kind, tag, name, look, on, verdict: "unread", why: problem };
    return { kind, tag, name, look, on, ink, ground, ratio: rounded(ratio), stated: stated && rounded(stated), minimum, verdict: verdictOf(ratio, minimum, off) };
  });
}

const rounded = (ratio) => Math.round(ratio * 100) / 100;

function verdictOf(ratio, minimum, off) {
  if (ratio >= minimum - TOLERANCE) return "ok";
  return off ? "off" : "fails";
}
