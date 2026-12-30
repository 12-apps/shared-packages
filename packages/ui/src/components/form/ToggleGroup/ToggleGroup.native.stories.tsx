import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { expect, within } from 'storybook/test';

import { ToggleGroup } from './ToggleGroup.native';
import { tinted } from './ToggleGroup.tint.native';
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

const SYSTEMS = [
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'android', label: 'Android' },
];

function FramedCases(): React.JSX.Element {
  const { palette } = useUiTheme();
  const cases = [
    { title: 'Chosen and unchosen' },
    { title: 'Hugging its parts', fullWidth: false },
    { title: 'A disabled part', options: [...SYSTEMS.slice(0, 2), { ...SYSTEMS[2]!, disabled: true }] },
    { title: 'Disabled, the chosen part included', disabled: true },
    { title: 'Quiet selection', selection: 'quiet' as const },
    { title: 'Tinted selection', selection: tinted },
    { title: 'Too long for its part', options: [{ value: 'windows', label: 'Windows 11 para computadores de balcão' }, ...SYSTEMS.slice(1)] },
  ];
  return (
    <View style={[styles.page, { backgroundColor: palette.background.default }]}>
      {cases.map(({ title, ...props }) => (
        <View key={title}>
          <Text style={{ color: palette.text.secondary }}>{title}</Text>
          <ToggleGroup look="framed" variant="exclusive" labelWeight="semibold" aria-label={title} options={SYSTEMS} value="windows" {...props} />
        </View>
      ))}
    </View>
  );
}

export const Framed: Story = {
  render: () => <FramedCases />,
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('group', { name: 'Chosen and unchosen' });
    await expect(within(group).getByRole('button', { name: 'Windows' })).toHaveAttribute('aria-pressed', 'true');
  },
};

const OFF_CASES = [
  { title: 'Plain' },
  { title: 'Quiet', selection: 'quiet' as const },
  { title: 'Framed', look: 'framed' as const },
  { title: 'Segmented', look: 'segmented' as const },
  { title: 'Segmented, field tone', look: 'segmented' as const, tone: 'field' as const },
];
const KILO_OFF = [OPTIONS[0]!, { ...OPTIONS[1]!, disabled: true }];

/** Each look with its chosen part off, then with the whole group off. */
function OffLooks(): React.JSX.Element {
  const { palette } = useUiTheme();
  return (
    <View style={[styles.page, { backgroundColor: palette.background.default }]}>
      {OFF_CASES.map(({ title, ...props }) => (
        <View key={title}>
          <Text style={{ color: palette.text.secondary }}>{title}</Text>
          <ToggleGroup variant="exclusive" aria-label={`${title}, a part off`} options={KILO_OFF} value="kg" {...props} />
          <ToggleGroup variant="exclusive" aria-label={`${title}, all off`} options={OPTIONS} value="kg" disabled {...props} />
        </View>
      ))}
    </View>
  );
}

export const Off: Story = {
  render: () => <OffLooks />,
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('group', { name: 'Plain, all off' });
    await expect(within(group).getByRole('button', { name: 'Por kg' })).toHaveAttribute('aria-disabled', 'true');
  },
};
