import type { BoxLinkAddress, BoxLinkLook, BoxLinkRoute } from './BoxLink.base';
import type { FixedElementProps } from '../fixed-element.types';

interface AnchorProps extends Omit<FixedElementProps<'a'>, keyof BoxLinkRoute | keyof BoxLinkLook>, BoxLinkLook {}

/** A web `BoxLink` to a screen of the host. */
export interface BoxLinkRouteProps extends AnchorProps, BoxLinkRoute {}

/** A web `BoxLink` to a plain address. */
export interface BoxLinkAddressProps extends AnchorProps, BoxLinkAddress {}

/**
 * The web `BoxLink`: every `Box` prop, `sx` included, an `<a>`'s own
 * attributes and events, and either `to` or `href`, never both.
 */
export type BoxLinkProps = BoxLinkRouteProps | BoxLinkAddressProps;
