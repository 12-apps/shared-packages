import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import Svg from 'react-native-svg';
import { describe, expect, it, vi } from 'vitest';

import { ToggleGroup } from './ToggleGroup.native';
import { fieldDisabledOf, fieldLineOf } from './ToggleGroup.tones';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { cardGradient } from '../../layout/Card/Card.gradient';
import { Card } from '../../layout/Card/Card.native';

const theme = createUiTheme();
const OPTIONS = [
  { value: 'unit', label: 'Por unidade' },
  { value: 'kg', label: 'Por kg', ariaLabel: 'Vende por quilo' },
];

describe('ToggleGroup (native)', () => {
  it('names the group and its parts under the web test ids, the chosen one checked', () => {
    render(<ToggleGroup aria-label="Como vende" value="unit" options={OPTIONS} dataTestId="sells-by" />);
    const group = screen.getByTestId('sells-by');
    expect(group).toHaveAttribute('role', 'group');
    expect(group).toHaveAttribute('aria-label', 'Como vende');
    expect(screen.getByTestId('sells-by-item-unit')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('sells-by-item-kg')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('sells-by-item-kg')).toHaveAttribute('aria-label', 'Vende por quilo');
  });

  it('reports the pressed value, and null for the chosen one, as MUI does', () => {
    const onChange = vi.fn();
    render(<ToggleGroup variant="exclusive" value="unit" options={OPTIONS} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('toggle-group-item-kg'));
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 'kg');
    fireEvent.click(screen.getByTestId('toggle-group-item-unit'));
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), null);
  });

  it('toggles each value of a multiple group', () => {
    const onChange = vi.fn();
    render(<ToggleGroup variant="multiple" value={['unit']} options={OPTIONS} onChange={onChange} />);
    expect(screen.getByTestId('toggle-group-item-kg')).toHaveAttribute('role', 'button');
    fireEvent.click(screen.getByTestId('toggle-group-item-kg'));
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), ['unit', 'kg']);
  });

  it('ignores a tap while busy and says so, and takes none while disabled', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ToggleGroup busy value="unit" options={OPTIONS} onChange={onChange} />);
    expect(screen.getByTestId('toggle-group')).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(screen.getByTestId('toggle-group-item-kg'));
    expect(onChange).not.toHaveBeenCalled();
    rerender(<ToggleGroup disabled value="unit" options={OPTIONS} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('toggle-group-item-kg'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('toggle-group-item-kg')).toHaveAttribute('aria-disabled', 'true');
  });

  it('draws the segmented field look: one hairline frame, equal parts, the chosen filled', () => {
    render(
      <ToggleGroup look="segmented" tone="field" fullWidth={false} partMinWidth={120} partMinHeight={48} partPaddingX={1.5} value="kg" options={OPTIONS} />,
    );
    const line = fieldLineOf(theme.palette);
    expect(screen.getByTestId('toggle-group')).toHaveStyle({ borderTopWidth: '1px', borderTopColor: line, borderTopLeftRadius: '8px' });
    const unit = screen.getByTestId('toggle-group-item-unit');
    const kg = screen.getByTestId('toggle-group-item-kg');
    expect(unit).toHaveStyle({ minWidth: '120px', minHeight: '48px', paddingLeft: '12px', flexGrow: '1', backgroundColor: 'rgb(255, 255, 255)' });
    // The line beside the chosen part takes its fill.
    expect(kg).toHaveStyle({ backgroundColor: theme.palette.primary.main, borderLeftWidth: '1px', borderLeftColor: theme.palette.primary.main });
  });

  it('sizes fit parts to their labels, never under 40 x 40', () => {
    render(<ToggleGroup look="fit" value="unit" options={OPTIONS} />);
    expect(screen.getByTestId('toggle-group-item-kg')).toHaveStyle({ minWidth: '40px', minHeight: '40px', flexGrow: '0' });
  });

  it('greys a disabled field-tone group, its ink at 4.5:1 or better, with no brand fill or seam (sp#1277 B1)', () => {
    render(<ToggleGroup disabled look="segmented" tone="field" value="kg" options={OPTIONS} />);
    const greyed = fieldDisabledOf(theme.palette);
    expect(screen.getByTestId('toggle-group-item-unit')).toHaveStyle({ backgroundColor: greyed.ground });
    expect(screen.getByText('Por unidade')).toHaveStyle({ color: greyed.ink });
    expect(screen.getByTestId('toggle-group-item-kg')).toHaveStyle({ backgroundColor: greyed.chosenGround, borderLeftColor: fieldLineOf(theme.palette) });
    expect(screen.getByText('Por kg')).toHaveStyle({ color: greyed.chosenInk });
    for (const mode of ['light', 'dark'] as const) {
      const pair = fieldDisabledOf(createUiTheme({ mode }).palette);
      expect(getContrastRatio(pair.ink, pair.ground)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(pair.chosenInk, pair.chosenGround)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('says its error state and its description on the group alone, as on the web', () => {
    render(<ToggleGroup value="unit" options={OPTIONS} aria-invalid aria-describedby="sale-error" />);
    const group = screen.getByRole('group');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(group).toHaveAttribute('aria-describedby', 'sale-error');
    for (const option of screen.getAllByRole('button')) {
      expect(option).not.toHaveAttribute('aria-invalid');
      expect(option).not.toHaveAttribute('aria-describedby');
    }
  });

  it('writes neither attribute when the caller gives none', () => {
    render(<ToggleGroup value="unit" options={OPTIONS} />);
    expect(screen.getByRole('group')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('group')).not.toHaveAttribute('aria-describedby');
  });
});

describe.each(['light', 'dark'] as const)('ToggleGroup at rest on a gradient Card, %s (native)', (mode) => {
  it.each(['grouped', 'framed'] as const)('%s: its label and its icon read on what is behind them', (look) => {
    const ui = createUiTheme({ mode });
    const [stop = ''] = cardGradient(ui, [ui.palette.primary], false).rest;
    const icon = <Svg testID="icon" stroke="currentColor" />;
    render(
      <UiProvider theme={ui}>
        <Card variant="gradient"><ToggleGroup look={look} options={[{ value: 'a', label: 'Esquerda', icon }]} /></Card>
      </UiProvider>,
    );
    const ground = look === 'framed' ? ui.palette.background.paper : stop;
    const label = window.getComputedStyle(screen.getAllByText('Esquerda')[0] as Element).color;
    const inherited = window.getComputedStyle(screen.getByTestId('icon').parentElement as Element).color;
    expect(getContrastRatio(label, ground)).toBeGreaterThanOrEqual(ui.contrast.text);
    expect(inherited).toBe(label);
  });
});
