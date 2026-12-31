import { isLengthExpression } from './box-expression';

const said = new Set<string>();

/** Native: a size written as a CSS expression is not drawn there, said once per value, in development only. */
function warnOfLostExpression(prop: string, value: string): void {
  const development = typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
  const loss = `Box: \`${prop}="${value}"\` is a CSS expression, which a phone cannot work out, so the box is sized without it. Give it a number or a percentage there.`;
  if (!development || said.has(loss)) return;
  said.add(loss);
  // eslint-disable-next-line no-console -- a config warning has no other channel.
  console.warn(loss);
}

/** A box's layout as native takes it: a `height` or a `minHeight` written as a CSS expression is left out, and said. */
export function withoutExpressions<L extends { height?: unknown; minHeight?: unknown }>(layout: L): L {
  const kept = { ...layout };
  for (const key of ['height', 'minHeight'] as const) {
    const size = layout[key];
    if (!isLengthExpression(size)) continue;
    delete kept[key];
    warnOfLostExpression(key, size);
  }
  return kept;
}
