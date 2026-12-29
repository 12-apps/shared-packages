import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Text } from '../components/typography/Text/index.native';
import { Icon } from './Icon.native';

/** `size="text"` on a device: the nearest ui `Text` gives the size, the window gives the reader's text scale. */
function scaleText(fontScale: number): void {
  vi.spyOn(ReactNative.Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
}

const glyph = <Icon name="Home" size="text" testID="glyph" />;
const drawn = (): { width: number; transform: string } => {
  const svg = screen.getByTestId('glyph');
  return { width: Number.parseFloat(svg.getAttribute('width') ?? ''), transform: window.getComputedStyle(svg).transform };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Icon size="text" (native)', () => {
  it.each([
    ['its size step', <Text key="t" size="lg">{glyph}</Text>, 18],
    ['a fontSize in its style', <Text key="t" style={[{ fontSize: 30 }]}>{glyph}</Text>, 30],
    ['the innermost of two', <Text key="t" size="lg"><Text style={{ fontSize: 10 }}>{glyph}</Text></Text>, 10],
  ])('is 1.1 times the text around it: %s', (_, element, fontSize) => {
    scaleText(1);
    render(element);
    expect(drawn().width).toBeCloseTo(fontSize * 1.1);
    expect(drawn().transform).toContain('translateY');
  });

  it("grows with the reader's text scale, as the text does", () => {
    scaleText(2);
    render(<Text style={{ fontSize: 20 }}>{glyph}</Text>);
    expect(drawn().width).toBeCloseTo(44);
  });

  it('grows no further than a text that limits or refuses the scale', () => {
    scaleText(2);
    const { rerender } = render(<Text style={{ fontSize: 20 }} maxFontSizeMultiplier={1.5}>{glyph}</Text>);
    expect(drawn().width).toBeCloseTo(33);
    rerender(<Text style={{ fontSize: 20 }} allowFontScaling={false}>{glyph}</Text>);
    expect(drawn().width).toBeCloseTo(22);
  });

  it('takes the md body size outside a Text, and is not moved off a line that is not there', () => {
    scaleText(1);
    render(glyph);
    expect(drawn().width).toBeCloseTo(16 * 1.1);
    expect(drawn().transform).toBe('');
  });
});

describe('Icon size="px(N)" (native)', () => {
  it("is that number in dp, whatever the reader's text scale and the text around it", () => {
    scaleText(2);
    render(
      <Text style={{ fontSize: 30 }}>
        <Icon name="Home" size="px(20)" testID="glyph" />
      </Text>,
    );
    expect(drawn()).toEqual({ width: 20, transform: '' });
  });
});

describe('Icon inline (native)', () => {
  const sized = <Icon name="Home" size="px(20)" inline testID="glyph" />;

  it('keeps its size and is lowered by 0.15 of the text around it', () => {
    scaleText(1);
    render(<Text style={{ fontSize: 40 }}>{sized}</Text>);
    expect(drawn()).toEqual({ width: 20, transform: 'translateY(6px)' });
  });

  it('is not moved outside a Text', () => {
    scaleText(1);
    render(sized);
    expect(drawn()).toEqual({ width: 20, transform: '' });
  });
});
