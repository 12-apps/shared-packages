import * as React from 'react';

import { linkKey } from './navigation-context';

/** What is read of a browser's element, typed by hand: the native build checks this file with no DOM. */
interface Focusable {
  focus?: (options: { preventScroll: boolean }) => void;
  ownerDocument?: { activeElement: unknown; body: unknown } | null;
}

/** A server draws no focus, and React warns of a layout effect there. */
const useBrowserLayoutEffect = 'window' in globalThis ? React.useLayoutEffect : React.useEffect;

const hasFocus = (link: Focusable | null): boolean => link !== null && link.ownerDocument?.activeElement === link;

/** Focuses the link, unless something else took the focus: a browser gives a lost one to the body. */
function takeFocus(link: Focusable | null): void {
  const page = link?.ownerDocument;
  if (!page || (page.activeElement !== null && page.activeElement !== page.body)) return;
  link.focus?.({ preventScroll: true });
}

interface OneLinkProps<Drawn> {
  /** The address is outside the app. */
  external: boolean;
  /** The ref of the element the link draws, when its owner already keeps one. */
  drawn?: React.RefObject<Drawn | null>;
  /** Draws the link, `ref` on its element. */
  children: (ref: React.RefObject<Drawn | null>) => React.JSX.Element;
}

/** The kind the link was of when it left with the focus. */
type Left = React.RefObject<string | null>;

function OneKind<Drawn>({ kind, left, drawn, children }: Omit<OneLinkProps<Drawn>, 'external'> & { kind: string; left: Left }): React.JSX.Element {
  const own = React.useRef<Drawn>(null);
  const ref = drawn ?? own;
  useBrowserLayoutEffect(() => {
    const from = left.current;
    left.current = null;
    if (from !== null && from !== kind) takeFocus(ref.current as Focusable | null);
    // React runs this before it takes the element away, while the element still has the focus.
    return () => {
      left.current = hasFocus(ref.current as Focusable | null) ? kind : null;
    };
  }, [kind, left, ref]);
  return children(ref);
}

/**
 * One link to the person on the keyboard, whose address may change between the
 * app and the outside. The two kinds call a different number of hooks
 * (`useLinkBinding`), so React has to draw each on an element of its own; when
 * the one that leaves has the focus, the one that comes takes it. At any other
 * time the focus is left alone. A device tells of no focus: nothing moves there.
 * What `children` draws calls the hooks in a component of its own. Internal to
 * the navigation pieces: not exported from the entry.
 */
export function OneLink<Drawn>({ external, ...link }: OneLinkProps<Drawn>): React.JSX.Element {
  const left: Left = React.useRef<string | null>(null);
  const kind = linkKey(external);
  return <OneKind key={kind} kind={kind} left={left} {...link} />;
}
