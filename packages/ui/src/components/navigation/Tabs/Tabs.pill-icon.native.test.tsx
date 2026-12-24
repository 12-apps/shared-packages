import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Tabs } from './Tabs.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { decomposeColor } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card/Card.native';
import { Text } from '../../typography/Text/Text.native';

/** A selected pill paints the brand under its icon slot (FUT-8028): a muted or a role's Text there is read on that fill. */
describe('Text in the icon slot of a selected pill (native)', () => {
  const ui = createUiTheme();

  it.each(['outlined', 'gradient'] as const)('reads on the pill in a %s Card', (variant) => {
    const icon = (
      <>
        <Text color="secondary">muted</Text>
        <Text color="primary">brand</Text>
      </>
    );
    const items = [{ id: 'a', label: 'Vendas', icon, content: null }];
    render(<UiProvider theme={ui}><Card variant={variant}><Tabs variant="pills" closeTabLabel="Fechar" value="a" onChange={() => undefined} items={items} /></Card></UiProvider>);
    const pill = getComputedStyle(screen.getByRole('tab')).backgroundColor;
    const seen = (word: string): number => exactSeen(getComputedStyle(screen.getByText(word)).color, pill);

    expect(seen('muted')).toBeGreaterThan(4);
    expect(seen('brand')).toBeGreaterThan(ui.contrast.nonText);
  });

  it('hands the slot the pill as the host typed it, beside the one it paints', () => {
    const { primary } = ui.palette;
    const read = vi.fn<(ground: UiTheme['paintedOn']) => void>();
    const Probe = (): null => {
      read(useUiTheme().paintedOn);
      return null;
    };
    const items = [{ id: 'a', label: 'Vendas', icon: <Probe />, content: null }];
    render(<UiProvider theme={ui}><Tabs variant="pills" closeTabLabel="Fechar" value="a" onChange={() => undefined} items={items} /></UiProvider>);
    const under = read.mock.lastCall?.[0];
    const rgb = (colors: readonly string[] | undefined): number[][] | undefined => colors?.map((color) => decomposeColor(color).values);

    expect(rgb(under?.typedOn)).toEqual(rgb([tintOf(primary)]));
    expect(rgb(under?.typedOn)).not.toEqual(rgb(under?.grounds));
  });
});
