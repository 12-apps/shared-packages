import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { nativeElement } from './box-element';
import type { BoxProps } from './Box.types.native';
import { BoxButton } from '../BoxButton/BoxButton.native';
import { Stack } from '../Stack/Stack.native';

/** `component`, the corners (FUT-7891) and the rem gap (FUT-9319) on the native `Box`. The `@ts-expect-error` lines are `pnpm check-types`'. */
export function typed(props: BoxProps): React.ReactElement {
  const ref = React.createRef<View>();
  const slot: React.ComponentType<BoxProps> = Box;
  return (
    <>
      <Box component="label" htmlFor="field" ref={ref} />
      <Box component="time" dateTime="2026-01-01" />
      <Box component="fieldset" disabled />
      <Box component="details" open />
      <Box component="td" colSpan={2} />
      <Box component="th" scope="col" />
      <Stack component="ol" start={2} radius="1.5x" />
      <Box component="h1" radius="50%" />
      <Box {...props} radius="rem(12)" />
      <Stack component="ul" gap="rem(20)" />
      {/* @ts-expect-error a gap has no percentage */}
      <Box gap="50%" />
      {React.createElement(slot, props)}
      {/* @ts-expect-error a `li` has no `htmlFor` */}
      <Box component="li" htmlFor="x" />
      {/* @ts-expect-error a `label` has no `colSpan` */}
      <Stack component="label" colSpan={2} />
      {/* @ts-expect-error native types no control */}
      <Box component="button" />
      {/* @ts-expect-error an attribute needs its element */}
      <Box htmlFor="x" />
      {/* @ts-expect-error no such corner */}
      <Box radius="round" />
    </>
  );
}

/** An inline callback beside a `component` keeps its parameter's type, a union of elements included. */
export function inline(wide: boolean): React.ReactElement {
  return (
    <>
      <Box component={wide ? 'div' : 'section'} onLayout={(event) => event.nativeEvent.layout.width} />
      <Stack component={wide ? 'ul' : 'ol'} onLayout={(event) => event.nativeEvent.layout.width} />
      <Box component="li" ref={(node) => node?.measure(() => undefined)} />
      <Box component="div" ref={(node) => node?.measure(() => undefined)} />
      <Stack component={wide ? 'ul' : 'ol'} ref={(node) => node?.measure(() => undefined)} />
    </>
  );
}

describe('Box `component` (native)', () => {
  it('takes the element attributes off what reaches the View', () => {
    expect(nativeElement('label', { htmlFor: 'a', testID: 't' })).toEqual({ rest: { testID: 't' }, heading: {} });
    expect(nativeElement('td', { colSpan: 2, rowSpan: 2, headers: 'h' }).rest).toEqual({});
    expect(nativeElement(undefined, { htmlFor: 'a' }).rest).toEqual({ htmlFor: 'a' });
  });

  it.each([1, 2, 3, 4, 5, 6])('gives an h%i the heading role and its level', (level) => {
    render(<Box component={`h${level}` as 'h1'} testID="heading" />);
    const heading = screen.getByRole('heading', { level });
    expect(heading).toHaveAttribute('data-testid', 'heading');
  });

  it('gives a stack drawn as a heading the role too', () => {
    render(<Stack component="h3" />);
    expect(screen.getByRole('heading', { level: 3 })).toBeTruthy();
  });

  it('makes a heading of its role and level, and nothing else', () => {
    // No `accessible`: see `Box.focusable.native.test.tsx`.
    expect(nativeElement('h2', {})).toStrictEqual({ rest: {}, heading: { role: 'heading', 'aria-level': 2 } });
  });

  it.each(['role', 'accessibilityRole'])('adds nothing to a heading that names its %s', (prop) => {
    expect(nativeElement('h2', { [prop]: 'alert' })).toStrictEqual({ rest: { [prop]: 'alert' }, heading: {} });
  });

  it.each(['role', 'accessibilityRole'])('reads an undefined %s as no role, and takes it off the View', (prop) => {
    expect(nativeElement('h2', { [prop]: undefined })).toStrictEqual({ rest: {}, heading: { role: 'heading', 'aria-level': 2 } });
  });

  it('keeps the heading of a box whose role is conditional and off', () => {
    render(
      <>
        <Box component="h2" role={undefined} />
        <Stack component="h3" accessibilityRole={undefined} />
      </>,
    );
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3 })).toBeTruthy();
  });

  it('gives no other element a role, and leaves a role the caller names', () => {
    render(
      <>
        <Box component="section" />
        <Box component="h2" role="alert" />
      </>,
    );
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('writes no element or attribute to the page', () => {
    render(<Box component="label" htmlFor="field" testID="box" />);
    const box = screen.getByTestId('box');
    expect(box.tagName).toBe('DIV');
    expect(box.hasAttribute('for')).toBe(false);
    expect(box.hasAttribute('component')).toBe(false);
  });
});

describe('Box corners (native)', () => {
  /** What react-native-web paints for the corner. */
  function drawn(radius: unknown): unknown {
    render(<Box radius={radius as BoxProps['radius']} testID="box" />);
    return getComputedStyle(screen.getByTestId('box')).borderTopLeftRadius;
  }

  it.each([
    ['1.5x', '6px'],
    ['rem(12)', '12px'],
    ['50%', '50%'],
    [12, '12px'],
    ['lg', '8px'],
    ['rem(a)', ''],
  ] as const)('draws radius %s as %s', (radius, css) => {
    expect(drawn(radius)).toBe(css);
  });
});

describe('Box rem gap (native)', () => {
  const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

  it('draws a rem gap as that many dp, on a flex column', () => {
    render(
      <>
        <Box gap="rem(20)" testID="box" />
        <Stack gap="rem(20)" testID="stack" />
        <BoxButton direction="column" gap="rem(20)" onClick={() => undefined} dataTestId="button" />
      </>,
    );
    for (const id of ['box', 'stack', 'button']) {
      expect(styleOf(id).gap).toBe('20px');
      expect(styleOf(id).flexDirection).toBe('column');
    }
  });

  it('draws no gap for a string that is not a rem length', () => {
    const untyped = ['1.5x', '50%', 'rem(a)', 'rem(-4)', '20'].map((gap) => ({ gap }) as object);
    render(
      <>
        <Box direction="row" testID="none" />
        {untyped.map((props, index) => (
          <Box key={index} direction="row" {...props} testID={`not-${index}`} />
        ))}
      </>,
    );
    untyped.forEach((_, index) => expect(styleOf(`not-${index}`).gap).toBe(styleOf('none').gap));
  });

  it('lets an axis of its own win over it', () => {
    render(<Box gap="rem(20)" columnGap={1} testID="box" />);
    expect(styleOf('box').gap).toBe('20px');
    expect(styleOf('box').columnGap).toBe('8px');
  });
});
