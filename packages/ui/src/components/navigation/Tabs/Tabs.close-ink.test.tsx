/**
 * The close glyph of a web tab reads on the ground of its variant (FUT-8028).
 *
 * The rule is asserted where it is declared, and the rendered button against its
 * selector: jsdom does not weigh a descendant rule over the button's own.
 */
import { alpha, createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Tabs } from './Tabs';
import { TAB_CLOSE } from './Tabs.metrics';
import { TAB_CLOSE_CLASS, tabsRootStyles } from './Tabs.styles';

const closeOf = (selected: boolean): HTMLElement => {
  render(
    <ThemeProvider theme={createTheme()}>
      <Tabs
        closeTabLabel="Fechar"
        value={selected ? 'a' : 'b'}
        onChange={() => {}}
        variant="pills"
        items={[
          { id: 'a', label: 'A', content: null, closable: true },
          { id: 'b', label: 'B', content: null },
        ]}
      />
    </ThemeProvider>,
  );
  return screen.getByRole('button', { name: 'Fechar' });
};

describe('the close glyph of a tab', () => {
  it.each(['light', 'dark'] as const)('on a selected pill, %s, takes the ink of the fill, at rest and hovered', (mode) => {
    const theme = createTheme({ palette: { mode } });
    const ink = theme.palette.primary.contrastText;
    expect(tabsRootStyles({ theme, customVariant: 'pills' })).toHaveProperty(
      ['& .MuiTab-root', '&.Mui-selected', `& .${TAB_CLOSE_CLASS}`],
      { color: ink, '&:hover': { color: ink, backgroundColor: alpha(ink, TAB_CLOSE.hoverWash) } },
    );
  });

  it('is reached by that rule on the selected tab only', () => {
    const reached = `.MuiTabs-root .MuiTab-root.Mui-selected .${TAB_CLOSE_CLASS}`;
    expect(closeOf(true).matches(reached)).toBe(true);
  });

  it("keeps the page's grey on an idle pill", () => {
    const close = closeOf(false);
    expect(close.matches(`.Mui-selected .${TAB_CLOSE_CLASS}`)).toBe(false);
    expect(close).toHaveStyle({ color: createTheme().palette.action.active });
  });

  it.each(['default', 'underline', 'enclosed'])('keeps it on a selected %s tab, which is no solid fill', (customVariant) => {
    expect(JSON.stringify(tabsRootStyles({ theme: createTheme(), customVariant }))).not.toContain(TAB_CLOSE_CLASS);
  });
});
