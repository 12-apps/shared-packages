/**
 * A `focusable` box must not swallow the controls it holds (FUT-6802, review B1).
 *
 * On iOS a `View` with `accessible` is ONE VoiceOver element: everything inside
 * it, a button included, is no longer reachable on its own. react-native-web
 * drops `accessible` without a trace, so the DOM cannot tell; this file wraps
 * `View` to record the props each one was given, and holds that no view the
 * box draws is marked `accessible`, while the pressable inside stays a button.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const viewSpy = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Real = actual.View as unknown as React.ComponentType<Record<string, unknown>>;
  const View = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    viewSpy(props);
    return React.createElement(Real, { ...props, ref });
  });
  return { ...actual, View };
});

const { Pressable, Text } = await import('react-native');
const { Box } = await import('./Box.native');
const { Stack } = await import('../Stack/Stack.native');

describe('Box (native) focusable', () => {
  beforeEach(() => {
    viewSpy.mockClear();
  });

  it('keeps a pressable inside it its own accessibility element', () => {
    render(
      <Box focusable dataTestId="target">
        <Text>Limite do plano atingido.</Text>
        <Pressable role="button" aria-label="Ver planos" onPress={() => undefined} testID="plans" />
      </Box>,
    );
    const given = viewSpy.mock.calls.map(([props]) => props);
    const box = given.find((props) => props.testID === 'target');
    expect(box?.tabIndex).toBe(-1);
    expect(given.filter((props) => props.accessible === true)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Ver planos' })).toBe(screen.getByTestId('plans'));
  });
});

describe('Box (native) heading', () => {
  beforeEach(() => {
    viewSpy.mockClear();
  });

  const held = <Pressable role="button" aria-label="Ver planos" onPress={() => undefined} testID="plans" />;

  it.each([
    ['Box', <Box component="h2" testID="heading">{held}</Box>],
    ['Stack', <Stack component="h2" testID="heading">{held}</Stack>],
  ])('keeps a pressable inside a heading %s its own accessibility element', (_name, heading) => {
    render(heading);
    const given = viewSpy.mock.calls.map(([props]) => props);
    const view = given.find((props) => props.testID === 'heading');
    expect([view?.role, view?.['aria-level']]).toEqual(['heading', 2]);
    expect(given.filter((props) => props.accessible === true)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Ver planos' })).toBe(screen.getByTestId('plans'));
  });
});
