import type { CSSProperties, JSX } from 'react';

import { Text } from '../Text';
import type { InlineTextProps } from './InlineText.types';

/** What the text around gives, for each thing the caller left out; its colour's own fade is the only one seen. */
const taken = ({ color, size, weight }: InlineTextProps): CSSProperties => ({
  fontFamily: 'inherit',
  letterSpacing: 'inherit',
  transition: 'none',
  ...(color === undefined ? { color: 'inherit' } : null),
  ...(size === undefined ? { fontSize: 'inherit', lineHeight: 'inherit' } : null),
  ...(weight === undefined ? { fontWeight: 'inherit' } : null),
});

/** Words that look like the text around them, but for what is given. See InlineText.md. */
export function InlineText(props: InlineTextProps): JSX.Element {
  return <Text {...props} style={taken(props)} />;
}
