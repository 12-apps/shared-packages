import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText, View } from 'react-native';
import { describe, expect, it } from 'vitest';

import type { DrawerProps } from './Drawer.types.native';
import { Drawer, DrawerContent } from './index.native';

/**
 * WHICH DRAWERS ARE AS TALL AS THEIR CONTENT: a `top` or `bottom` one with no
 * height to draw. As in `Dialog.height`, the style that decides it is asserted.
 */
const HUGS: Array<[string, Partial<DrawerProps>]> = [
  ['bottom, auto', { anchor: 'bottom', height: 'auto' }],
  ['top, auto', { anchor: 'top', height: 'auto' }],
  ['bottom, auto, with a maxHeight', { anchor: 'bottom', height: 'auto', paperStyle: { maxHeight: 300 } }],
];
const FILLS: Array<[string, Partial<DrawerProps>]> = [
  ['bottom, as tall as the window by default', { anchor: 'bottom' }],
  ['bottom, a number', { anchor: 'bottom', height: 320 }],
  ['top, a viewport unit', { anchor: 'top', height: '50dvh' }],
  ['left, which reads no height', { anchor: 'left', height: 'auto' }],
  ['right', { anchor: 'right' }],
  // A caller shared with the web can still pass one: the types leave it out.
  ['bottom, auto, with a height in paperStyle', { anchor: 'bottom', height: 'auto', paperStyle: { height: 320 } as DrawerProps['paperStyle'] }],
];

/** The drawer's scroller, its column and the content, from the outermost in. */
function growing(props: Partial<DrawerProps>): HTMLElement[] {
  render(
    <Drawer open onClose={() => undefined} dataTestId="d" {...props}>
      <DrawerContent>corpo</DrawerContent>
      <RNText>rodapé</RNText>
    </Drawer>,
  );
  const outer = screen.getByTestId('d-paper').firstElementChild as HTMLElement;
  return [outer, outer.firstElementChild as HTMLElement, screen.getByTestId('drawer-content')];
}

describe('what a Drawer (native) holds', () => {
  it.each(HUGS)('does not grow in one as tall as its content: %s', (_name, props) => {
    for (const node of growing(props)) expect(node).toHaveStyle({ flexGrow: '0', flexShrink: '1' });
  });

  it.each(FILLS)('grows in one with a height to fill: %s', (_name, props) => {
    for (const node of growing(props)) expect(node).toHaveStyle({ flexGrow: '1', flexShrink: '1' });
  });

  it.each([
    ['behind a wrapper', true, <View key="w"><DrawerContent>corpo</DrawerContent></View>],
    ['under scroll={false}', false, <DrawerContent key="c">corpo</DrawerContent>],
  ])('reaches a DrawerContent %s', (_name, scroll, children) => {
    const drawer = (height: DrawerProps['height']): React.JSX.Element => (
      <Drawer open onClose={() => undefined} anchor="bottom" height={height} scroll={scroll}>{children}</Drawer>
    );
    const { rerender } = render(drawer('auto'));
    expect(screen.getByTestId('drawer-content')).toHaveStyle({ flexGrow: '0' });
    rerender(drawer(320));
    expect(screen.getByTestId('drawer-content')).toHaveStyle({ flexGrow: '1' });
  });

  it('answers for its own paper, whatever drawer it is rendered in', () => {
    render(
      <Drawer open onClose={() => undefined} anchor="bottom" height="auto">
        <Drawer open onClose={() => undefined}><DrawerContent>corpo</DrawerContent></Drawer>
      </Drawer>,
    );
    expect(screen.getByTestId('drawer-content')).toHaveStyle({ flexGrow: '1' });
  });
});
