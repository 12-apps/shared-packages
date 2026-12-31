import type { CSSObject } from '@mui/material/styles/index.js';

/**
 * The rule a field writes for one part of it, found by the part's own selector however many others the rule lists beside
 * it. It throws when no rule names the part, so a renamed selector is never read as the ink of the theme.
 */
export function writtenRule(written: CSSObject, part: string): Record<string, unknown> {
  const key = Object.keys(written).find((selectors) => selectors === part || selectors.split(/, (?=& |&:|&\.)/).includes(part));
  if (key === undefined) throw new Error(`no rule for ${part} among: ${Object.keys(written).join(' | ')}`);
  return written[key] as Record<string, unknown>;
}
