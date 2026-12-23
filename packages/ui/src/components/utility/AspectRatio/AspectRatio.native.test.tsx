import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';

import { AspectRatio } from './AspectRatio.native';
import type { AspectRatioProps } from './AspectRatio.types.native';

/** The three views: the capped outer one, the ratio one and the one holding the children. */
function draw(props: Omit<AspectRatioProps, 'children'>) {
  render(
    <AspectRatio testID="box" {...props}>
      <Text>conteúdo</Text>
    </AspectRatio>,
  );
  const outer = screen.getByTestId('box');
  const ratio = outer.firstElementChild as HTMLElement;
  return { outer, ratio, content: ratio.firstElementChild as HTMLElement };
}

describe('AspectRatio (native)', () => {
  it.each([
    [undefined, 16 / 9],
    ['16:9', 16 / 9],
    ['4:3', 4 / 3],
    ['1:1', 1],
    ['3:2', 3 / 2],
    ['21:9', 21 / 9],
  ] as const)('holds variant %s at its ratio', (variant, expected) => {
    const { ratio } = draw({ variant });
    expect(parseFloat(ratio.style.aspectRatio)).toBeCloseTo(expected, 5);
  });

  it('takes a custom ratio, and falls back to 16:9 without one', () => {
    expect(parseFloat(draw({ variant: 'custom', ratio: 2.5 }).ratio.style.aspectRatio)).toBe(2.5);
  });

  it('falls back to 16:9 for custom with no ratio', () => {
    expect(parseFloat(draw({ variant: 'custom' }).ratio.style.aspectRatio)).toBeCloseTo(16 / 9, 5);
  });

  it('ignores ratio outside custom', () => {
    expect(parseFloat(draw({ variant: '1:1', ratio: 3 }).ratio.style.aspectRatio)).toBe(1);
  });

  it('spans the parent, centres the children and clips them', () => {
    const { outer, content } = draw({});
    expect(getComputedStyle(outer).width).toBe('100%');
    expect(content).toHaveTextContent('conteúdo');
    const style = getComputedStyle(content);
    expect(style.position).toBe('absolute');
    expect(style.flexDirection).toBe('row');
    expect(style.alignItems).toBe('center');
    expect(style.justifyContent).toBe('center');
    expect(style.overflowX).toBe('hidden');
  });

  it('reads a cap of 1 or less as a fraction and above it as design px', () => {
    const { outer } = draw({ maxWidth: 0.5, maxHeight: 240 });
    expect(outer.style.maxWidth).toBe('50%');
    expect(outer.style.maxHeight).toBe('240px');
  });

  it('takes % and px strings', () => {
    const { outer } = draw({ maxWidth: '80%', maxHeight: '120px' });
    expect(outer.style.maxWidth).toBe('80%');
    expect(outer.style.maxHeight).toBe('120px');
  });

  it('ignores a CSS length it cannot read', () => {
    expect(draw({ maxWidth: '20rem' }).outer.style.maxWidth).toBe('');
  });

  it('lets style win on the outer view and resolves every test id spelling', () => {
    render(
      <AspectRatio dataTestId="spelled" style={{ width: 200 }}>
        <Text>x</Text>
      </AspectRatio>,
    );
    expect(screen.getByTestId('spelled').style.width).toBe('200px');
  });
});
