import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { expect, within } from 'storybook/test';

import { PasswordStrength } from './PasswordStrength.native';
import { REQUIREMENT } from './PasswordStrength.metrics';
import type { PasswordStrengthProps } from './PasswordStrength.types.native';
import { PT_BR_PASSWORD_STRENGTH_COPY as copy } from '../../../pt-BR';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/**
 * The native meter at a phone's width, in the states the shared stories do not
 * hold still: each band, the three shapes side by side, and long words.
 */
const meta: Meta<typeof PasswordStrength> = {
  title: 'Form/PasswordStrength/Native',
  component: PasswordStrength,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:PasswordStrength'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({ page: { padding: 16, gap: 24 } });
const SHAPES = ['linear', 'steps', 'circular'] as const;

/** One password in the three shapes; the list only under the first, so they fit on a phone. */
function Shapes(props: Partial<PasswordStrengthProps> & Pick<PasswordStrengthProps, 'value'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.page, { backgroundColor: theme.palette.background.default }]}>
      {SHAPES.map((variant, index) => (
        <PasswordStrength
          key={variant}
          copy={copy}
          animated={false}
          variant={variant}
          showRequirements={index === 0}
          data-testid={`strength-${variant}`}
          {...props}
        />
      ))}
    </View>
  );
}

const inBand =
  (band: string): Story['play'] =>
  async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(band)).toHaveLength(SHAPES.length);
    for (const meter of canvas.getAllByRole('progressbar')) await expect(meter).toHaveAttribute('aria-valuetext', band);
  };

/** No password yet: the list is there to read, and no band is named. */
export const Empty: Story = {
  render: () => <Shapes value="" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByTestId('close-icon')).toHaveLength(5);
    for (const band of Object.values(copy.bands)) await expect(canvas.queryByText(band)).toBeNull();
  },
};

export const Weak: Story = {
  render: () => <Shapes value="Senha" showSuggestions />,
  play: inBand(copy.bands.weak),
};

export const Medium: Story = {
  render: () => <Shapes value="abcdefgh" />,
  play: inBand(copy.bands.fair),
};

export const Strong: Story = {
  render: () => <Shapes value="Abcdef1!" />,
  play: inBand(copy.bands.strong),
};

const longCopy: PasswordStrengthProps['copy'] = {
  ...copy,
  strengthHeading: 'Força da senha que você está criando para entrar na sua conta',
  bands: { ...copy.bands, weak: 'Fraca, ainda dá para melhorar bastante antes de continuar' },
  requirements: {
    ...copy.requirements,
    uppercase: 'Pelo menos uma letra maiúscula em qualquer posição da senha, de A até Z',
  },
  suggestions: {
    ...copy.suggestions,
    special: 'Adicione caracteres especiais, como exclamação, arroba, cerquilha ou cifrão',
  },
};

/** Words longer than the line wrap inside the box, and push nothing off the screen. */
export const LongWords: Story = {
  render: () => <Shapes copy={longCopy} value="Senha" showSuggestions />,
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByTestId('strength-linear');
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    const parts = within(box);
    for (const icon of [...parts.getAllByTestId('check-icon'), ...parts.getAllByTestId('close-icon')]) {
      await expect(icon.getBoundingClientRect().width).toBe(REQUIREMENT.iconSize);
    }
  },
};
