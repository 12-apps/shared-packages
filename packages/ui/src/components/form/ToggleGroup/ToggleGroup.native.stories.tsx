import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { expect, within } from 'storybook/test';

import { ToggleGroup } from './ToggleGroup.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The native group as a refused form field: the error says what to choose. */
const meta: Meta<typeof ToggleGroup> = {
  title: 'Form/ToggleGroup/Native',
  component: ToggleGroup,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:ToggleGroup'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const styles = StyleSheet.create({ page: { padding: 16, gap: 8, minHeight: 844 } });
const ERROR = 'Escolha como vender este produto';
const OPTIONS = [
  { value: 'unit', label: 'Por unidade' },
  { value: 'kg', label: 'Por kg' },
];

function Refused(): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View style={[styles.page, { backgroundColor: palette.background.default }]}>
      <ToggleGroup
        aria-label="Forma de venda"
        aria-invalid
        aria-describedby="sale-error"
        accessibilityHint={ERROR}
        look="segmented"
        tone="field"
        value={null}
        options={OPTIONS}
      />
      <Text nativeID="sale-error" style={{ color: palette.danger.main }}>
        {ERROR}
      </Text>
    </View>
  );
}

export const Invalid: Story = {
  render: () => <Refused />,
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('group', { name: 'Forma de venda' });
    await expect(group).toHaveAttribute('aria-invalid', 'true');
    await expect(group).toHaveAccessibleDescription(ERROR);
  },
};
