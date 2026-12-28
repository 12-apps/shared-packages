import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Chip } from './Chip.native';
import { Avatar } from '../Avatar/Avatar.native';

afterEach(cleanup);

/** Counts the times it is built: a box that swaps its element builds it again. */
function Built({ mounts }: { mounts: () => void }): React.JSX.Element {
  React.useEffect(() => mounts(), [mounts]);
  return <Text>M</Text>;
}

const noop = (): void => undefined;

/**
 * Each prop on, off and on again, over a box that starts without it. A box that
 * gains a press is drawn under a `button` role throughout: react-native-web
 * draws that role as a `<button>`, which a device does not.
 */
const builds = (draw: (mounts: () => void, props: object) => React.ReactElement, props: object): number => {
  const mounts = vi.fn();
  const view = render(draw(mounts, {}));
  for (const step of [props, {}, props]) view.rerender(draw(mounts, step));
  return mounts.mock.calls.length;
};

const AS_BUTTON = { role: 'button' } as const;

describe('a Chip keeps what is in its slot', () => {
  it.each([
    ['onClick', { onClick: noop }, AS_BUTTON],
    ['onLongPress', { onLongPress: noop }, {}],
    ['selectable', { selectable: true }, {}],
    ['disabled', { disabled: true }, {}],
  ])('while %s comes and goes', (_, props, throughout) => {
    const chip = (mounts: () => void, given: object): React.ReactElement => (
      <Chip label="Mesa 4" avatar={<Built mounts={mounts} />} {...throughout} {...given} />
    );
    expect(builds(chip, props)).toBe(1);
  });
});

describe('an Avatar keeps what is in it', () => {
  const avatar = (mounts: () => void, given: object): React.ReactElement => (
    <Avatar alt="Ana" dataTestId="avatar" {...given}>
      <Built mounts={mounts} />
    </Avatar>
  );

  it.each([
    ['onClick', { onClick: noop }, AS_BUTTON],
    ['onLongPress', { onLongPress: noop }, {}],
    ['interactive', { interactive: true, onClick: noop }, AS_BUTTON],
    ['disabled', { disabled: true }, {}],
  ])('while %s comes and goes', (_, props, throughout) => {
    expect(builds((mounts, given) => avatar(mounts, { ...throughout, ...given }), props)).toBe(1);
  });

  // What is in it is not drawn while it loads, so the box itself is followed.
  it('while loading comes and goes', () => {
    const { rerender } = render(avatar(noop, {}));
    const box = screen.getByTestId('avatar');
    for (const given of [{ loading: true }, {}]) rerender(avatar(noop, given));
    expect(screen.getByTestId('avatar')).toBe(box);
  });
});
