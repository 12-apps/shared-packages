/**
 * The link every screen of the surface draws: the host's own, given what it
 * always was, or the package's default.
 */
import type { ComponentType, JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { BoxLink } from '@12-apps/ui/layout/BoxLink';
import { Text } from '@12-apps/ui/typography/Text';

import { linkTarget } from './link-target';
import type { EntitlementsLinkProps, ResolvedWebConfig } from './web-config';

type WordSize = 'sm' | 'md';

/**
 * How far the press area reaches over and under the words: 40 px to press on
 * the shortest line. In `px()`, as the gaps around a link are: a plain number
 * grows with the browser's font size and then lies on the button above. Small
 * words sit under a sentence and 9 px over the next row, which would take the
 * press; the others stand 16 px from a control on both sides.
 */
const PRESS_ROOM = {
  sm: { top: 'px(-16)', bottom: 'px(-8)' },
  md: { top: 'px(-8)', bottom: 'px(-8)' },
} as const;

/** Written, not the browser's own: that one goes round the press area too. */
const RING = { width: 2, offset: 0 };

type AnchorProps = Omit<EntitlementsLinkProps, 'to'> &
  ReturnType<typeof linkTarget> & { underline: 'none'; position: 'relative'; focusRing: typeof RING };

/** Typed by the host contract, a browser's anchor: a device gives `onClick` its own press event. */
const Anchor = BoxLink as ComponentType<AnchorProps>;

/**
 * A browser loads the address; a device goes there through the host's router.
 * The words carry the ink and its line, so both follow the theme: the bare
 * anchor is the browser's blue, on a dark page too. The press area is a box of
 * its own, so the keyboard's focus ring goes round the words and not over the
 * line above. It is a `pressLayer`: a device draws no view for an empty box, and
 * would take the press on the words alone.
 */
function DefaultLink({
  to,
  size,
  children,
  ...rest
}: EntitlementsLinkProps & { size: WordSize }): JSX.Element {
  return (
    <Anchor underline="none" position="relative" focusRing={RING} {...linkTarget(to)} {...rest}>
      <Text as="span" size={size} color="primary" underline>
        {children}
      </Text>
      <Box pressLayer position="absolute" {...PRESS_ROOM[size]} left={0} right={0} />
    </Anchor>
  );
}

/** `size` is the text around, which only the default needs told: a host's own link takes it as it always did. */
export function SurfaceLink({
  config,
  size,
  ...link
}: EntitlementsLinkProps & { config: ResolvedWebConfig; size: WordSize }): JSX.Element {
  const Host = config.LinkComponent;
  return Host === undefined ? <DefaultLink size={size} {...link} /> : <Host {...link} />;
}
