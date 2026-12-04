/**
 * `SettingToggle` — the colour, the whole-row tap target, the switch's contrast
 * and focus ring, and its hit box (FUT-6181).
 *
 * jsdom has no layout and no pixels, so the look is asserted on the CSS the
 * switch emits; `SettingToggle.test.stories.tsx` and the browser measurement in
 * the pull request cover the rendered result.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_SETTING_SWITCH_COPY as COPY } from '../../../../en-US';
import { ThemeProvider, createTheme } from '../../../../mui/styles';
import type { Theme } from '../../../../mui/styles';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { SettingToggle } from '../SettingToggle';
import type { SettingToggleProps } from '../SettingCard.types';
import { emittedCss } from './emitted-css';

afterEach(cleanup);

const LIGHT = createTheme({ palette: { mode: 'light' } });
const DARK = createTheme({ palette: { mode: 'dark' } });

function renderToggle(
  props: Partial<SettingToggleProps> = {},
  theme: Theme = LIGHT,
  wrap: (toggle: ReactNode) => ReactNode = (toggle) => toggle,
) {
  const onChange = vi.fn();
  render(
    <ThemeProvider theme={theme}>
      {wrap(
        <SettingToggle
          title="Email alerts"
          summary="A message for every new sign-in"
          copy={COPY}
          dataTestId="toggle"
          checked={false}
          onChange={onChange}
          {...props}
        />,
      )}
    </ThemeProvider>,
  );
  return onChange;
}

/** Counts the click events the switch's input itself receives. */
function countInputClicks(): { count: () => number } {
  const clicks = vi.fn();
  input().addEventListener('click', clicks);
  return { count: () => clicks.mock.calls.length };
}

/** Lets a flip's save run its course (`useAsyncSwitch` calls `onChange` after an await). */
async function settle(): Promise<void> {
  await act(async () => undefined);
}

const input = () => screen.getByTestId('toggle-switch') as HTMLInputElement;
const switchRoot = () => input().closest('.MuiSwitch-root') as HTMLElement;
const css = () => emittedCss(switchRoot()).replace(/\s+/g, '');

/**
 * The value of `property` in the LAST emitted block whose selector ends with
 * `selectorTail` (the later block wins, as in the cascade). An empty tail means
 * the root's own block, with no descendant selector.
 */
function declared(selectorTail: string, property: string): string | undefined {
  const pattern = new RegExp(`(?:^|;)${property}:([^;]+)`, 'g');
  // Last declaration wins within a block too: Emotion merges MUI's own root styles and ours into one.
  const values = css()
    .split('}')
    .map((block) => block.split('{'))
    .filter(([selector, body]) =>
      Boolean(body) && (selectorTail === '' ? /^\.css-[\w-]+$/.test(selector ?? '') : Boolean(selector?.endsWith(selectorTail))),
    )
    .flatMap(([, body]) => Array.from((body ?? '').matchAll(pattern), (match) => match[1]));
  return values.at(-1);
}

/** A colour as the opaque one a reader sees on `ground` (contrast ignores alpha). */
const onGround = (colour: string, ground: string): string => {
  const { values } = decomposeColor(colour);
  const opacity = values[3] ?? 1;
  return opacity >= 1 ? colour : blend(ground, colour, opacity);
};

const remOf = (value: string | undefined): number => {
  if (value === '0') return 0;
  const match = value?.match(/^(-?[\d.]+)rem$/);
  if (!match) throw new Error(`not a rem length: ${value}`);
  return Number(match[1]);
};

describe('SettingToggle colour (FUT-6181 I1)', () => {
  it('fills the checked track with primary by default', () => {
    renderToggle({ checked: true });

    expect(input()).toBeChecked();
    expect(declared('.Mui-checked+.MuiSwitch-track', 'background-color')).toBe(LIGHT.palette.primary.main);
  });

  it('fills it with the palette colour the host names', () => {
    renderToggle({ checked: true, color: 'success' });

    expect(declared('.Mui-checked+.MuiSwitch-track', 'background-color')).toBe(LIGHT.palette.success.main);
  });
});

describe('SettingToggle row tap target (FUT-6181 I2)', () => {
  it('flips when the explanation under the title is tapped', async () => {
    const onChange = renderToggle();

    fireEvent.click(screen.getByTestId('toggle-summary'));
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('flips when the empty space of the card is tapped', async () => {
    const onChange = renderToggle();

    fireEvent.click(screen.getByTestId('toggle'));
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('flips exactly once for a tap on the title or on the switch itself', async () => {
    const onChange = renderToggle();
    const inputClicks = countInputClicks();

    // The label already clicks the input once; the row must not click it again.
    fireEvent.click(screen.getByTestId('toggle-title'));
    await settle();
    expect(inputClicks.count()).toBe(1);
    expect(onChange).toHaveBeenCalledTimes(1);

    fireEvent.click(input());
    await settle();
    expect(inputClicks.count()).toBe(2);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('lets one click reach an ancestor per tap, and flips once', async () => {
    const ancestorClicks = vi.fn();
    const onChange = renderToggle({}, LIGHT, (toggle) => (
      <div onClick={ancestorClicks} role="presentation">
        {toggle}
      </div>
    ));

    fireEvent.click(screen.getByTestId('toggle-summary'));
    await settle();

    expect(ancestorClicks).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('flips once inside a link that prevents its default, which sees one click', async () => {
    const linkClicks = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onChange = renderToggle({}, LIGHT, (toggle) => (
      <a href="#settings" onClick={linkClicks}>
        {toggle}
      </a>
    ));

    fireEvent.click(screen.getByTestId('toggle-summary'));
    await settle();

    expect(linkClicks).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('flips inside a focusable ancestor (only controls INSIDE the row keep their tap)', async () => {
    const onChange = renderToggle({}, LIGHT, (toggle) => <div tabIndex={0}>{toggle}</div>);

    fireEvent.click(screen.getByTestId('toggle-summary'));
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('leaves a roving-tabindex widget item (role="radio", tabindex -1) to itself', async () => {
    const onChange = renderToggle({
      summary: (
        <span role="radiogroup" aria-label="Frequency">
          <span role="radio" aria-checked="true" tabIndex={0}>
            Daily
          </span>
          <span role="radio" aria-checked="false" tabIndex={-1} data-testid="weekly">
            Weekly
          </span>
        </span>
      ),
    });

    fireEvent.click(screen.getByTestId('weekly'));
    await settle();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves anything with a tabindex, -1 included, to itself', async () => {
    const onChange = renderToggle({
      summary: (
        <span>
          A custom widget item:{' '}
          <span tabIndex={-1} data-testid="roving">
            inactive item
          </span>
        </span>
      ),
    });

    fireEvent.click(screen.getByTestId('roving'));
    await settle();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves focus to the switch after a row tap', async () => {
    renderToggle();

    fireEvent.click(screen.getByTestId('toggle-summary'));
    await settle();

    // jsdom cannot tell a pointer focus from a keyboard one; the ring staying
    // off is the browser story `RowTapFocusesTheSwitch`'s.
    await waitFor(() => expect(input()).toHaveFocus());
  });

  it('flips once for Space on the focused switch (the click the browser fires on the input)', async () => {
    const onChange = renderToggle();
    // Focus staying on the switch is the browser story's (`KeyboardFlip`); here, the count.

    // A browser turns Space on a focused checkbox into one click on the input.
    fireEvent.keyDown(input(), { key: ' ', code: 'Space' });
    fireEvent.keyUp(input(), { key: ' ', code: 'Space' });
    fireEvent.click(input());
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('leaves a link, a button and a portalled menu inside the row to themselves', async () => {
    function PortalMenu(): ReactNode {
      return createPortal(<div data-testid="menu-backdrop">menu</div>, document.body);
    }
    const onChange = renderToggle({
      titleAction: (
        <>
          <a href="#help" data-testid="help-link">
            Help
          </a>
          <button type="button" data-testid="more">
            More
          </button>
          <PortalMenu />
        </>
      ),
    });

    fireEvent.click(screen.getByTestId('help-link'));
    fireEvent.click(screen.getByTestId('more'));
    fireEvent.click(screen.getByTestId('menu-backdrop'));
    await settle();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not flip while the words are being selected', async () => {
    const onChange = renderToggle();
    const summary = screen.getByTestId('toggle-summary');
    const range = document.createRange();
    range.selectNodeContents(summary);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);

    fireEvent.click(summary);
    await settle();

    window.getSelection()?.removeAllRanges();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not flip at the end of a drag-select that started outside the row', async () => {
    const onChange = renderToggle({}, LIGHT, (toggle) => (
      <>
        <p data-testid="before">Words above the setting</p>
        {toggle}
      </>
    ));
    const summary = screen.getByTestId('toggle-summary');
    const range = document.createRange();
    range.setStart(screen.getByTestId('before').firstChild as Node, 2);
    range.setEnd(summary.firstChild as Node, 5);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);

    fireEvent.click(summary);
    await settle();

    window.getSelection()?.removeAllRanges();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not flip a disabled row', async () => {
    const onChange = renderToggle({ disabled: true });

    fireEvent.click(screen.getByTestId('toggle-summary'));
    fireEvent.click(screen.getByTestId('toggle'));
    await settle();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('wears the pointer only while a tap can flip it', () => {
    renderToggle();
    expect(emittedCss(screen.getByTestId('toggle')).replace(/\s+/g, '')).toContain('cursor:pointer');
    cleanup();

    renderToggle({ disabled: true });
    expect(emittedCss(screen.getByTestId('toggle')).replace(/\s+/g, '')).not.toContain('cursor:pointer');
  });

  it('drops the pointer while a save is pending, when a tap is ignored', async () => {
    renderToggle({ onChange: () => new Promise<void>(() => undefined) });
    fireEvent.click(input());
    await settle();

    expect(input()).toHaveAttribute('aria-busy', 'true');
    expect(emittedCss(screen.getByTestId('toggle')).replace(/\s+/g, '')).not.toContain('cursor:pointer');
  });

  it('keeps the switch the one control: no role, tab stop or second name on the row', () => {
    renderToggle();

    expect(screen.getAllByRole('switch')).toHaveLength(1);
    expect(screen.getByRole('switch', { name: 'Email alerts' })).toBe(input());
    expect(screen.getByTestId('toggle')).not.toHaveAttribute('tabindex');
    expect(screen.getByTestId('toggle')).not.toHaveAttribute('role');
  });
});

describe.each([
  ['light', LIGHT],
  ['dark', DARK],
] as const)('SettingToggle switch contrast, %s (FUT-6181 I3, I4)', (_mode, theme) => {
  const paper = theme.palette.background.paper;

  it('draws the resting track at 3:1 or more against the card', () => {
    renderToggle({}, theme);

    const track = declared('.MuiSwitch-track', 'background-color');
    expect(track).toBeDefined();
    expect(getContrastRatio(onGround(track as string, paper), paper)).toBeGreaterThanOrEqual(3);
  });

  it('rings keyboard focus at 3:1 or more against the card', () => {
    renderToggle({}, theme);

    const outline = declared('.Mui-focusVisible+.MuiSwitch-track', 'outline');
    expect(outline).toBeDefined();
    const colour = (outline as string).replace(/^\S+solid/, '');
    expect(getContrastRatio(onGround(colour, paper), paper)).toBeGreaterThanOrEqual(3);
  });
});

describe('SettingToggle switch hit box (FUT-6181 I5)', () => {
  it('keeps the hidden input inside the track, off and on', () => {
    renderToggle();

    const trackWidth = remOf(declared('', 'width'));
    const width = remOf(declared('.MuiSwitch-switchBase.MuiSwitch-input', 'width'));
    const restLeft = remOf(declared('.MuiSwitch-switchBase.MuiSwitch-input', 'left'));
    const onLeft = remOf(declared('.Mui-checked.MuiSwitch-input', 'left'));
    // The switch base travels right when checked; the input moves back by the same distance.
    const travel = remOf(declared('.MuiSwitch-switchBase.Mui-checked', 'transform')?.replace(/^translateX\((.+)\)$/, '$1'));

    expect(restLeft).toBeGreaterThanOrEqual(0);
    expect(restLeft + width).toBeLessThanOrEqual(trackWidth);
    expect(travel + onLeft).toBeGreaterThanOrEqual(0);
    expect(travel + onLeft + width).toBeLessThanOrEqual(trackWidth);
  });
});
