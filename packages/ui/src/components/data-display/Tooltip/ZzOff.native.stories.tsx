import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { Tooltip } from './Tooltip.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';
import { Button } from '../../form/Button/Button.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Input } from '../../form/Input/Input.native';
import { Select } from '../../form/Select/Select.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Textarea } from '../../form/Textarea/Textarea.native';
import { Box } from '../../layout/Box/Box.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

const meta: Meta = {
  title: 'Zz/Off',
  parameters: { layout: 'fullscreen' },
  decorators: [(Story) => <PortalHost><Story /></PortalHost>],
};
export default meta;

const noop = (): void => undefined;
const at = (id: string, child: React.ReactElement): React.ReactElement => (
  <Tooltip title="Libere no plano" dataTestId={id}>{child}</Tooltip>
);

export const All: StoryObj = {
  render: () => (
    <Box p={2}>
      <Stack gap={2}>
        {at('input', <Input label="Nome" helperText="Ajuda" disabled />)}
        {at('textarea', <Textarea label="Nota" disabled />)}
        {at('select', <Select label="Mesa" options={[{ value: 'a', label: 'Mesa 4' }]} value="a" disabled />)}
        {at('checkbox', <Checkbox label="Aceito" disabled />)}
        {at('switch', <Switch label="Ativo" description="Descrição" disabled />)}
        {at('button', <Button disabled>Imprimir</Button>)}
        {at('toggle', <SettingToggle title="Avisos" summary="Resumo" checked onChange={noop} copy={COPY} disabled />)}
        {at('group', (
          <SettingGroup title="Cozinha" summary="Resumo" inactiveHint="Ligue antes" checked onChange={noop} copy={COPY} disabled>
            <Text>Dentro</Text>
          </SettingGroup>
        ))}
      </Stack>
    </Box>
  ),
};
