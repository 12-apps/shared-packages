/**
 * The plain upload button is the library's own `Button` (FUT-7781). It was MUI's
 * raw one, which drew 36.5px and capitals, let the label fall under 4.5:1 when
 * hovered or focused, and rested its outline on a 2:1 border.
 *
 * jsdom hovers nothing, so a state's paint is read from the emitted CSS.
 */
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider, createTheme, type Theme } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UPLOAD_BUTTON_COPY } from '../../../locales';
import { rgbValues } from '../../../tokens/color';
import { Button } from '../Button';
import { exactRatio, inkOn } from '../Button/Button.hover';
import { wordRatio } from './word-ratio';
import { UploadButton, type UploadButtonProps } from '../UploadButton';

const LABEL = 4.5;
const EDGE = 3;
const VARIANTS = { default: 'solid', outline: 'outline', ghost: 'text' } as const;
type Variant = keyof typeof VARIANTS;
const NAMES = Object.keys(VARIANTS) as Variant[];

/** The default themes, and the host ones the defects were seen in: an orange brand on its own grounds. */
const THEMES: Record<string, Theme> = {
  'the default light theme': createTheme(),
  'the default dark theme': createTheme({ palette: { mode: 'dark' } }),
  'a host light theme': createTheme({
    palette: { primary: { main: '#B9501F' }, background: { default: '#F4F6F3', paper: '#F4F6F3' } },
  }),
  'a host dark theme': createTheme({
    palette: {
      mode: 'dark',
      primary: { main: '#ED7B1F', dark: '#B9501F', contrastText: '#1C231C' },
      background: { default: '#1C231C', paper: '#283127' },
    },
  }),
};

const upload = (theme: Theme, props: Partial<UploadButtonProps>): HTMLElement => {
  render(
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <UploadButton
        copy={UPLOAD_BUTTON_COPY['pt-BR']}
        label="Trocar imagem"
        onSelect={() => undefined}
        data-testid="upload"
        {...props}
      />
    </ThemeProvider>,
  );
  return screen.getByTestId('upload');
};

/** Every rule, those in a media query too: MUI writes its own hover under `(hover: hover)`. */
const allRules = (rules: CSSRuleList): CSSStyleRule[] =>
  [...rules].flatMap((rule) => (rule instanceof CSSMediaRule ? allRules(rule.cssRules) : [rule as CSSStyleRule]));

/** The last value emitted for the element's own class in `state` (`''` is at rest). */
function emitted(element: HTMLElement, state: string, properties: string[]): string | undefined {
  const own = [...element.classList].filter((name) => name.startsWith('css-')).map((name) => `.${name}${state}`);
  return [...document.styleSheets]
    .flatMap((sheet) => allRules(sheet.cssRules))
    .filter((rule) => own.includes(rule.selectorText))
    .flatMap((rule) => properties.map((property) => rule.style.getPropertyValue(property)))
    .filter(Boolean)
    .at(-1);
}

/** What a property paints in `state`: its own value or the resting one, through the variable MUI's raw button names. */
function painted(element: HTMLElement, state: string, properties: string[]): string | undefined {
  const value = emitted(element, state, properties) ?? emitted(element, '', properties);
  const variable = /^var\((--[\w-]+)/.exec(value ?? '')?.[1];
  return variable ? painted(element, state, [variable]) : value;
}

const paint = (button: HTMLElement, state: string): { ink: string; ground: string } => ({
  ink: painted(button, state, ['color']) ?? '',
  ground: painted(button, state, ['background', 'background-color']) ?? 'transparent',
});

const over = (ground: string, page: string): string => (ground === 'transparent' ? page : inkOn(ground, page));
const ratio = (ink: string, ground: string): number => exactRatio(rgbValues(inkOn(ink, ground)), rgbValues(ground));

afterEach(cleanup);

describe.each(NAMES)('UploadButton %s', (variant) => {
  it.each([false, true])('is floored at 40px with the label as written (disabled: %s)', (disabled) => {
    const style = getComputedStyle(upload(createTheme(), { variant, disabled }));
    expect(style.minHeight).toBe('2.5rem');
    expect(style.textTransform).toBe('none');
  });

  it('keeps the icon, the id, the class, the hint and the press, and takes none while a file goes up', () => {
    const idle = upload(createTheme(), { variant, className: 'mine', helperText: 'PNG', icon: <svg data-testid="own" /> });
    expect(idle).toContainElement(screen.getByTestId('own'));
    expect(idle).toHaveClass('mine');
    expect(idle).toHaveAccessibleDescription('PNG');
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const opened = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    fireEvent.click(idle);
    expect(opened).toHaveBeenCalledTimes(1);
    cleanup();

    const busy = upload(createTheme(), { variant, uploading: true });
    expect(busy).toBeDisabled();
    expect(busy).toHaveTextContent(UPLOAD_BUTTON_COPY['pt-BR'].uploading);
  });
});

describe.each(Object.entries(THEMES))('in %s', (_name, theme) => {
  const pages = [theme.palette.background.paper, theme.palette.background.default];

  // R1-ui-1: the label fell to 3.66:1 hovered and 2.90:1 focused.
  it.each(NAMES)('%s: the label reads at 4.5:1 at rest and hovered', (variant) => {
    const button = upload(theme, { variant });
    for (const page of pages) {
      for (const state of ['', ':hover']) {
        const { ink, ground } = paint(button, state);
        expect(ratio(ink, over(ground, page)), `${state || 'rest'} over ${page}`).toBeGreaterThanOrEqual(LABEL);
      }
    }
  });

  // One emotion class is one set of rules: focus, press and disabled follow the library too.
  it.each(NAMES)("%s: draws every state with the library Button's own rules", (variant) => {
    const css = (element: HTMLElement): string[] => [...element.classList].filter((name) => name.startsWith('css-'));
    const button = upload(theme, { variant });
    render(
      <ThemeProvider theme={theme}>
        <Button variant={VARIANTS[variant]} dataTestId="library">
          Trocar imagem
        </Button>
      </ThemeProvider>,
    );
    expect(css(button)).toEqual(css(screen.getByTestId('library')));
  });

  // The whole box faded at 0.6: the hint read 2.29:1 and the label 4.2:1.
  it('dropzone: its words read at 4.5:1 while it is disabled, with a file going up or not', () => {
    for (const uploading of [false, true]) {
      const area = upload(theme, { variant: 'dropzone', disabled: true, uploading });
      for (const words of ['Trocar imagem', UPLOAD_BUTTON_COPY['pt-BR'].dropzoneHint]) {
        for (const page of pages) {
          expect(wordRatio(within(area).getByText(words), page), `${words} over ${page}`).toBeGreaterThanOrEqual(LABEL);
        }
      }
      cleanup();
    }
  });

  // R1-ui-2: MUI's outline is the brand at 50%, 2.0:1 on a light page.
  it('outline: the border reads at 3:1 at rest', () => {
    const button = upload(theme, { variant: 'outline' });
    // The library names the colour in `border`; MUI's raw outline in `border-color`, through a variable.
    const named = /solid (#.+|rgb.+)/.exec(emitted(button, '', ['border']) ?? '')?.[1];
    const border = named ?? painted(button, '', ['border-color']) ?? '';
    for (const page of pages) expect(ratio(border, page), `${border} over ${page}`).toBeGreaterThanOrEqual(EDGE);
  });
});
