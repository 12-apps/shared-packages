import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Tabs } from './Tabs.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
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
});
