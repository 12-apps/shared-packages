import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Clipboard } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyCode } from './Code.copy.native';
import {
  Code,
  blockCodePadding,
  blockCodeStyle,
  blockCodeViewport,
  codeTextStyle,
  inlineCodeStyle,
} from './Code.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { neutralTones } from '../../../tokens/neutral-tones';
import { createUiTheme } from '../../../tokens/theme';

type WriteText = (text: string) => Promise<void>;

/** Gives jsdom's `navigator` a clipboard for one test; `afterEach` takes it away. */
function stubBrowserClipboard(writeText: WriteText): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
}

/** Lets the copy's awaited write settle inside `act`. */
async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

/**
 * Runs `press` with the test runner's own unhandled-rejection listeners set
 * aside, and returns what reached the host's handler (react-native-web's
 * `unhandledrejection`, Sentry's on a device) once the press has settled.
 */
async function unhandledAfter(press: () => void): Promise<unknown[]> {
  const runners = process.listeners('unhandledRejection');
  const reached: unknown[] = [];
  const host = (reason: unknown): void => {
    reached.push(reason);
  };
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', host);
  try {
    press();
    await act(async () => {
      // Node reports an unhandled rejection once the microtasks drain, before the next check phase.
      await new Promise((resolve) => setImmediate(resolve));
    });
  } finally {
    process.off('unhandledRejection', host);
    for (const runner of runners) process.on('unhandledRejection', runner);
  }
  return reached;
}

/**
 * Rendered through react-native-web, so `testID` is `data-testid` and the role
 * is the element the browser draws. What is asserted is the NUMBERS the web
 * `Code` derives its rem from, not a snapshot.
 */
describe('Code (native)', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
    vi.useRealTimers();
  });

  it('renders its children under every spelling of the test id', () => {
    render(
      <>
        <Code testID="a">a</Code>
        <Code dataTestId="b" variant="block">
          b
        </Code>
        <Code {...{ 'data-testid': 'c' }}>c</Code>
      </>,
    );
    for (const id of ['a', 'b', 'c']) expect(screen.getByTestId(id)).toHaveTextContent(id);
  });

  it('draws the code inside a <code> element, inline and as a block', () => {
    render(
      <>
        <Code testID="inline">x</Code>
        <Code testID="block" variant="block">
          y
        </Code>
      </>,
    );
    expect(screen.getByTestId('inline').querySelector('code')).toHaveTextContent('x');
    expect(screen.getByTestId('block').querySelector('code')).toHaveTextContent('y');
  });

  it('steps the inline size and padding as the web does, with no step at xl', () => {
    const ui = createUiTheme();
    const md = inlineCodeStyle(ui, 'md');
    expect(md.paddingVertical).toBe(4);
    expect(md.paddingHorizontal).toBe(8);
    expect(md.borderWidth).toBe(1);
    expect(md.borderRadius).toBe(ui.radius.md);
    expect(md.backgroundColor).toBe(alpha(tintOf(ui.palette.primary), 0.08));
    expect(inlineCodeStyle(ui, 'xs').paddingHorizontal).toBe(4);
    expect(inlineCodeStyle(ui, 'lg').paddingVertical).toBe(6);
    expect(codeTextStyle(ui, 'inline', 'sm').fontSize).toBe(13);
    expect(codeTextStyle(ui, 'inline', 'lg').lineHeight).toBeCloseTo(16 * 1.5);
    expect(codeTextStyle(ui, 'inline', 'xl').fontSize).toBeUndefined();
    expect(inlineCodeStyle(ui, 'xl').paddingVertical).toBeUndefined();
  });

  it('inks inline code in the dark primary (the primary in dark mode), a block in the text colour, white on a dark block', () => {
    const light = createUiTheme();
    // primary.main on its own 8% wash measured 4.04:1 in light mode; primary.dark clears 4.5:1.
    expect(codeTextStyle(light, 'inline', 'md').color).toBe(light.palette.primary.dark);
    expect(codeTextStyle(light, 'block', 'md').color).toBe(light.palette.text.primary);
    const dark = createUiTheme({ mode: 'dark' });
    expect(codeTextStyle(dark, 'inline', 'md').color).toBe(dark.palette.primary.main);
    expect(codeTextStyle(dark, 'block', 'md').color).toBe(ABSOLUTE_INK.white);
    expect(codeTextStyle(dark, 'highlight', 'md').color).toBe(dark.palette.text.primary);
  });

  it('frames a block on the surface, the inverse surface in dark, and a highlight with a primary rule', () => {
    const light = createUiTheme();
    expect(blockCodeStyle(light, 'block').backgroundColor).toBe(alpha(neutralTones(light).surface, 0.95));
    const dark = createUiTheme({ mode: 'dark' });
    expect(blockCodeStyle(dark, 'block').backgroundColor).toBe(alpha(neutralTones(dark).inverseSurface, 0.95));
    const highlight = blockCodeStyle(light, 'highlight');
    expect(highlight.borderLeftWidth).toBe(4);
    expect(highlight.borderLeftColor).toBe(light.palette.primary.main);
    expect(highlight.borderColor).toBe(alpha(light.palette.primary.main, 0.2));
  });

  it('pads a block by its step, and makes room for the copy button and the language badge', () => {
    const ui = createUiTheme();
    const plain = blockCodePadding(ui, { variant: 'block', size: 'md', copyable: false, labelled: false });
    expect(plain).toEqual({ paddingTop: 16, paddingBottom: 16, paddingLeft: 20, paddingRight: 20 });
    const both = blockCodePadding(ui, { variant: 'block', size: 'md', copyable: true, labelled: true });
    expect(both.paddingRight).toBe(0);
    expect(both.paddingTop).toBe(ui.spacing(2) + 24);
    expect(blockCodePadding(ui, { variant: 'block', size: 'xl', copyable: false, labelled: false }).paddingTop).toBe(0);
  });

  it('ends the code\'s scroll viewport left of the copy button, so no line runs under it', () => {
    const ui = createUiTheme();
    // The button's left edge, measured from the frame's inner right edge.
    const buttonLeft = ui.spacing(1) + 40;
    for (const variant of ['block', 'highlight'] as const) {
      const reserved = blockCodeViewport({ variant, size: 'md', copyable: true, labelled: false }).marginRight;
      expect(reserved).toBeGreaterThan(buttonLeft);
    }
    expect(blockCodeViewport({ variant: 'block', size: 'md', copyable: false, labelled: false })).toEqual({});
    render(
      <Code variant="highlight" copyable>
        {'const aVeryLongLineOfCodeThatRunsPastTheNarrowestPhoneWidth = 1;'}
      </Code>,
    );
    const frame = screen.getByTestId('code-copy-button').parentElement;
    const viewport = Array.from(frame?.children ?? []).find((child) => child.contains(screen.getByText(/aVeryLong/)));
    expect(viewport).toHaveStyle({ marginRight: '60px' });
  });

  it('keeps a copyable block as wide as its code plus the 60px button room, with no step padding on top', () => {
    const ui = createUiTheme();
    for (const variant of ['block', 'highlight'] as const) {
      for (const size of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
        const args = { variant, size, copyable: true, labelled: false };
        const room = Number(blockCodePadding(ui, args).paddingRight) + Number(blockCodeViewport(args).marginRight);
        expect(room).toBe(60);
      }
    }
    expect(blockCodePadding(ui, { variant: 'highlight', size: 'md', copyable: false, labelled: false }).paddingRight).toBe(20);
    render(
      <Code variant="block" copyable>
        {'const short = 1;'}
      </Code>,
    );
    const frame = screen.getByTestId('code-copy-button').parentElement;
    const viewport = Array.from(frame?.children ?? []).find((child) => child.contains(screen.getByText(/short/)));
    expect(viewport).toHaveStyle({ marginRight: '60px' });
    expect(viewport?.firstElementChild).toHaveStyle({ paddingRight: '0px', paddingLeft: '20px' });
  });

  it('gives the copy button a 40px target, the 16px glyph, and a copyable block the room for it', () => {
    const ui = createUiTheme();
    expect(blockCodePadding(ui, { variant: 'block', size: 'xs', copyable: true, labelled: false }).minHeight).toBe(
      40 + ui.spacing(2),
    );
    expect(blockCodePadding(ui, { variant: 'block', size: 'xs', copyable: false, labelled: false }).minHeight).toBeUndefined();
    render(
      <Code variant="block" size="xs" copyable>
        x
      </Code>,
    );
    const button = screen.getByTestId('code-copy-button');
    expect(button).toHaveStyle({ width: '40px', height: '40px' });
    const glyph = button.querySelector('svg');
    expect(glyph).toHaveAttribute('width', '16');
  });

  it('shows the language and numbers each line', () => {
    render(
      <Code variant="block" language="ts" lineNumbers testID="c">
        {'const a = 1;\nconst b = 2;'}
      </Code>,
    );
    expect(screen.getByText('ts')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('const b = 2;')).toBeInTheDocument();
    // The gutter is the theme's secondary ink, not the code's ink faded (0.5 measured 3.15:1).
    expect(screen.getByText('1')).toHaveStyle({ color: createUiTheme().palette.text.secondary });
    expect(screen.getByText('1')).not.toHaveStyle({ opacity: '0.5' });
  });

  it('draws the gradient ground only for a highlight', () => {
    const { container } = render(
      <>
        <Code variant="block">x</Code>
        <Code testID="highlight" variant="highlight">
          y
        </Code>
      </>,
    );
    const gradients = container.querySelectorAll('linearGradient');
    expect(gradients).toHaveLength(1);
    expect(screen.getByTestId('highlight')).toContainElement(gradients[0] ?? null);
  });

  it('copies the source, says so for two seconds, then goes back', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn<WriteText>().mockResolvedValue(undefined);
    stubBrowserClipboard(writeText);
    render(
      <UiProvider>
        <Code variant="block" copyable>
          npm install
        </Code>
      </UiProvider>,
    );
    const button = screen.getByTestId('code-copy-button');
    expect(button).toHaveAttribute('aria-label', 'Copy code');
    fireEvent.click(button);
    await flush();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('npm install');
    expect(button).toHaveAttribute('aria-label', 'Copied!');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(button).toHaveAttribute('aria-label', 'Copy code');
  });

  it('takes its labels from the props', () => {
    render(
      <Code variant="block" copyable copyLabel="Copiar código" copiedLabel="Copiado!">
        x
      </Code>,
    );
    expect(screen.getByTestId('code-copy-button')).toHaveAttribute('aria-label', 'Copiar código');
  });

  it('falls back to the React Native clipboard where the browser has none', async () => {
    const setString = vi.spyOn(Clipboard, 'setString').mockImplementation(() => undefined);
    try {
      render(
        <Code variant="block" copyable>
          x
        </Code>,
      );
      fireEvent.click(screen.getByTestId('code-copy-button'));
      await flush();
      expect(setString).toHaveBeenCalledWith('x');
    } finally {
      setString.mockRestore();
    }
  });

  it('ignores a copy of non-text children and stays silent when the clipboard refuses', async () => {
    const writeText = vi.fn<WriteText>().mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    stubBrowserClipboard(writeText);
    const { rerender } = render(
      <Code variant="block" copyable>
        <React.Fragment>x</React.Fragment>
      </Code>,
    );
    fireEvent.click(screen.getByTestId('code-copy-button'));
    await flush();
    expect(writeText).not.toHaveBeenCalled();
    rerender(
      <Code variant="block" copyable>
        x
      </Code>,
    );
    fireEvent.click(screen.getByTestId('code-copy-button'));
    await flush();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('code-copy-button')).toHaveAttribute('aria-label', 'Copy code');
  });

  it('swallows only the clipboard refusal and lets any other error through to the host', async () => {
    stubBrowserClipboard(vi.fn<WriteText>().mockRejectedValue(new DOMException('denied', 'NotAllowedError')));
    await expect(copyCode('x')).resolves.toBe(false);
    stubBrowserClipboard(vi.fn<WriteText>().mockRejectedValue(new DOMException('insecure', 'SecurityError')));
    await expect(copyCode('x')).resolves.toBe(false);
    const broken = new TypeError('writeText is broken');
    stubBrowserClipboard(vi.fn<WriteText>().mockRejectedValue(broken));
    await expect(copyCode('x')).rejects.toBe(broken);
    Reflect.deleteProperty(navigator, 'clipboard');
    const missing = new Error('native module is null');
    const setString = vi.spyOn(Clipboard, 'setString').mockImplementation(() => {
      throw missing;
    });
    try {
      await expect(copyCode('x')).rejects.toBe(missing);
    } finally {
      setString.mockRestore();
    }
  });

  it('lets an unexpected clipboard error out of the button, and keeps the refusal silent', async () => {
    const broken = new TypeError('writeText is broken');
    stubBrowserClipboard(vi.fn<WriteText>().mockRejectedValue(broken));
    const { unmount } = render(
      <Code variant="block" copyable>
        x
      </Code>,
    );
    const thrown = await unhandledAfter(() => fireEvent.click(screen.getByTestId('code-copy-button')));
    expect(thrown).toEqual([broken]);
    expect(screen.getByTestId('code-copy-button')).toHaveAttribute('aria-label', 'Copy code');
    unmount();

    stubBrowserClipboard(vi.fn<WriteText>().mockRejectedValue(new DOMException('denied', 'NotAllowedError')));
    render(
      <Code variant="block" copyable>
        x
      </Code>,
    );
    const refused = await unhandledAfter(() => fireEvent.click(screen.getByTestId('code-copy-button')));
    expect(refused).toEqual([]);
    expect(screen.getByTestId('code-copy-button')).toHaveAttribute('aria-label', 'Copy code');
  });

  it('shares the line inline and starts its own as a block', () => {
    const level = (Code as InlineLevel).inlineLevel;
    expect(typeof level).toBe('function');
    if (typeof level !== 'function') return;
    expect(level({})).toBe(true);
    expect(level({ variant: 'inline' })).toBe(true);
    expect(level({ variant: 'block' })).toBe(false);
    expect(level({ variant: 'highlight' })).toBe(false);
  });
});
