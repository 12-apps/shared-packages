/**
 * The link every screen of the surface draws: the host's own, given what it
 * always was, or the package's default.
 */
import type { ComponentType, JSX } from 'react';

import { BoxLink } from '@12-apps/ui/layout/BoxLink';
import { Text } from '@12-apps/ui/typography/Text';

import { linkTarget } from './link-target';
import type { EntitlementsLinkProps, ResolvedWebConfig } from './web-config';

/** Added above and below the words, and given back as margin: 40 px to press on the shortest line, and nothing around moves. */
const TAP_SPARE = 1.5;

type AnchorProps = Omit<EntitlementsLinkProps, 'to'> &
  ReturnType<typeof linkTarget> & { underline: 'none'; py: number; my: number };

/** Typed by the host contract, a browser's anchor: a device gives `onClick` its own press event. */
const Anchor = BoxLink as ComponentType<AnchorProps>;

type WordSize = 'sm' | 'md';

/**
 * A browser loads the address; a device goes there through the host's router.
 * The words carry the ink and its line, so both follow the theme: the bare
 * anchor is the browser's blue, on a dark page too.
 */
function DefaultLink({
  to,
  size,
  children,
  ...rest
}: EntitlementsLinkProps & { size: WordSize }): JSX.Element {
  return (
    <Anchor underline="none" py={TAP_SPARE} my={-TAP_SPARE} {...linkTarget(to)} {...rest}>
      <Text as="span" size={size} color="primary" underline>
        {children}
      </Text>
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
