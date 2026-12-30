import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { BoxButton } from '../BoxButton/BoxButton.native';
import { Stack } from '../Stack/Stack.native';

/** `hover.lift` and `corners`, native half. The web half is `Box.lift.test.tsx`. */

const styleOf = (id = 'box'): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
/** The device answers whether it reduces motion one tick later. */
const point = async (type: 'pointerover' | 'pointerout', pointerType = 'mouse'): Promise<void> => {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }), { pointerType });
  await act(async () => {
    fireEvent(screen.getByTestId('box'), event);
    await Promise.resolve();
  });
};
const device = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);

afterEach(() => void vi.restoreAllMocks());

describe('Box (native): hover.lift', () => {
  it('is the shadow and 3px up while a mouse is over the box, and no longer', async () => {
    device(false);
    render(<Box bg="paper" hover={{ lift: true }} dataTestId="box" />);
    await point('pointerover');
    expect(styleOf().boxShadow).toContain('0px 3px 3px -2px');
    expect(styleOf().transform).toBe('translateY(-3px)');
    await point('pointerout');
    expect(styleOf().boxShadow).toBe('');
    expect(styleOf().transform).toBe('');
  });

  it('is the shadow alone on a device that reduces motion', async () => {
    device(true);
    render(<Box hover={{ lift: true }} dataTestId="box" />);
    await point('pointerover');
    expect(styleOf().boxShadow).toContain('0px 3px 3px -2px');
    expect(styleOf().transform).toBe('');
  });

  it('is the shadow alone where the device does not say', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no answer'));
    render(<Box hover={{ lift: true }} dataTestId="box" />);
    await point('pointerover');
    expect(styleOf().boxShadow).toContain('0px 3px 3px -2px');
    expect(styleOf().transform).toBe('');
  });

  it('waits for the answer of this visit, not of the one before', async () => {
    const answers: ((reduced: boolean) => void)[] = [];
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(() => new Promise((resolve) => void answers.push(resolve)));
    const answer = async (visit: number, reduced: boolean): Promise<void> => {
      await act(async () => answers[visit]?.(reduced));
    };
    render(<Box hover={{ lift: true }} dataTestId="box" />);
    await point('pointerover');
    await point('pointerout');
    await point('pointerover');
    await answer(0, false);
    expect(styleOf().transform).toBe('');
    await answer(1, false);
    expect(styleOf().transform).toBe('translateY(-3px)');
    await point('pointerout');
    await point('pointerover');
    expect(styleOf().transform).toBe('');
    await answer(2, true);
    expect(styleOf().transform).toBe('');
  });

  it('keeps the box\'s own scale', async () => {
    device(false);
    render(<Box scale={0.5} hover={{ lift: true }} dataTestId="box" />);
    await point('pointerover');
    expect(styleOf().transform).toBe('translateY(-3px) scale(0.5)');
  });

  it.each([0, -1, Number.NaN])('a scale that is none, %s, is as ignored lifted as at rest', async (scale) => {
    device(false);
    render(<Box scale={scale} hover={{ lift: true }} dataTestId="box" />);
    expect(styleOf().transform).toBe('');
    await point('pointerover');
    expect(styleOf().transform).toBe('translateY(-3px)');
  });

  it('a touch never lifts it, and a box nobody points at asks the device nothing', async () => {
    const asked = device(false);
    render(<Box hover={{ lift: true }} dataTestId="box" />);
    await point('pointerover', 'touch');
    expect(styleOf().boxShadow).toBe('');
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('native corners', () => {
  const corners = (): string[] => {
    const style = styleOf();
    return [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
  };

  it.each([
    ['Box', <Box key="box" radius={8} corners={{ bottomLeft: 4 }} dataTestId="box" />],
    ['Stack', <Stack key="stack" radius={8} corners={{ bottomLeft: 4 }} dataTestId="box" />],
    ['BoxButton', <BoxButton key="button" radius={8} corners={{ bottomLeft: 4 }} onClick={() => undefined} dataTestId="box" />],
  ])('%s: one corner differs from radius', (_name, element) => {
    render(element);
    expect(corners()).toEqual(['8px', '8px', '8px', '4px']);
  });

  it('wins over a percentage radius', () => {
    render(<Box radius="50%" corners={{ topRight: 'lg' }} dataTestId="box" />);
    expect(corners()).toEqual(['50%', '8px', '50%', '50%']);
  });
});
