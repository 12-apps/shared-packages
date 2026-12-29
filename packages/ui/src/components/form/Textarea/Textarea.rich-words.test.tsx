import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Textarea } from './index';
import { PT_BR_RICH_EDITOR_TOOLBAR_COPY } from '../../../pt-BR';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';

// R5-ui-10: the editor stands on paper of its own, and wrote the ink of the card around it (18.73:1 fell to 1.27:1).
describe('the words typed in a rich Textarea', () => {
  // jsdom has no innerText, which the editor counts its characters by; and the editor is a chunk of its own, loaded here once.
  beforeAll(async () => {
    Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return (this as HTMLElement).textContent; } });
    await import('./TextareaRichEditor');
  });
  afterAll(() => {
    delete (HTMLElement.prototype as { innerText?: string }).innerText;
  });

  const inside = {
    page: (field: React.ReactNode) => field,
    'gradient Card': (field: React.ReactNode) => <Card variant="gradient">{field}</Card>,
    'clickable Card': (field: React.ReactNode) => <Card onClick={() => undefined}>{field}</Card>,
    'filled Box': (field: React.ReactNode) => <Box bg="primary">{field}</Box>,
  };
  const cases = (['light', 'dark'] as const).flatMap((mode) => Object.keys(inside).map((where) => [mode, where as keyof typeof inside] as const));

  /** jsdom matches no pseudo-element, so the rule of a placeholder is found by its host's class. */
  const placeholderOf = (host: Element, pseudo: string): string => {
    const rules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
    const own = rules.find(({ selectorText }) => selectorText.endsWith(pseudo) && !selectorText.includes(':disabled') && host.matches(selectorText.split(/[:[]/)[0] ?? ''));
    if (!own) throw new Error('no rule inks the placeholder');
    return own.style.color;
  };

  it.each(cases)('read on its own paper, with its placeholder: %s, %s', async (mode, where) => {
    const ui = createUiTheme({ mode });
    const show = (field: React.ReactNode) =>
      render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>{inside[where](field)}</ThemeProvider>);
    const { container, unmount } = show(<Textarea variant="rich" richEditorCopy={PT_BR_RICH_EDITOR_TOOLBAR_COPY} placeholder="Notes" />);
    const editor = await waitFor(() => {
      const found = container.querySelector('[contenteditable="true"]');
      if (!found) throw new Error('the editor is not drawn yet');
      return found;
    });
    const { paper } = ui.palette.background;
    expect(exactSeen(getComputedStyle(editor).color, paper)).toBeGreaterThanOrEqual(4.5);
    expect(exactSeen(placeholderOf(editor, ':empty::before'), paper)).toBeGreaterThanOrEqual(4.5);
    unmount();

    show(<Textarea placeholder="Notes" />);
    const plain = screen.getByPlaceholderText('Notes');
    expect(exactSeen(getComputedStyle(plain).color, paper)).toBeGreaterThanOrEqual(4.5);
    expect(exactSeen(placeholderOf(plain, '::placeholder'), paper)).toBeGreaterThanOrEqual(4.5);
  });
});
