import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import * as React from 'react';
import { View } from 'react-native';
import { expect, within } from 'storybook/test';

import { Portal } from './Portal.native';
import { PortalHost } from './PortalHost.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/Text.native';

const meta: Meta<typeof Portal> = { title: 'Utility/Portal (native)', component: Portal };

export default meta;
type Story = StoryObj<typeof Portal>;

/** The portalled block is written inside the small card and drawn over the whole screen. */
function Screen() {
  const theme = useUiTheme();
  const paper = {
    backgroundColor: theme.palette.background.paper,
    borderColor: theme.palette.divider,
    borderWidth: 1,
    padding: theme.spacing(2),
  };
  return (
    <View style={{ height: 420, backgroundColor: theme.palette.background.default }}>
      <PortalHost>
        <View testID="card" style={[paper, { margin: theme.spacing(2), height: 72, overflow: 'hidden' }]}>
          <Text>Resumo do pedido</Text>
          <Portal>
            <View style={[paper, { position: 'absolute', left: 16, right: 16, bottom: 16 }]}>
              <Text testID="floating">
                Seu pedido foi enviado para a cozinha. Avisaremos quando estiver pronto para
                retirada no balcão principal.
              </Text>
            </View>
          </Portal>
        </View>
      </PortalHost>
    </View>
  );
}

export const OverTheWholeScreen: Story = {
  render: () => <Screen />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The host draws what was portalled one commit after it mounts.
    await expect(await canvas.findByTestId('floating')).toBeVisible();
    await expect(canvas.getByTestId('card')).not.toContainElement(canvas.getByTestId('floating'));
  },
};
