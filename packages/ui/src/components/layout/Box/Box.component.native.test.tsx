import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { nativeElement } from './box-element';
import type { BoxProps } from './Box.types.native';
import { Stack } from '../Stack/Stack.native';

/** `component` and the corners on the native `Box` (FUT-7891). The `@ts-expect-error` lines are `pnpm check-types`'. */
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
