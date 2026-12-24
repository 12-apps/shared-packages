// TEMPORARY: the FUT-8937 screen check. Never committed.
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { Tooltip } from './Tooltip.native';
import { PT_BR_UPLOAD_BUTTON_COPY } from '../../../pt-BR';
import PrintOutlined from '../../../icons/glyphs/AttachFileOutlined';
import { Icon } from '../../../icons/Icon.native';
import { UserAvatar } from '../../../user-avatar/user-avatar.native';
import { Button } from '../../form/Button/Button.native';
import { UploadButton } from '../../form/UploadButton/UploadButton.native';
import { BoxLink } from '../../layout/BoxLink/BoxLink.native';
import { FilterTrigger } from '../../layout/ContentToolbar/FilterTrigger.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { Link } from '../../navigation/Link/Link.native';
import { Text } from '../../typography/Text/Text.native';
import { AnimatedIcon } from '../../utility/AnimatedIcon/AnimatedIcon.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { RecordingRouter } from '../../navigation/Link/Link.stories.fixture';

const meta: Meta = { title: 'Zz/TabStops', parameters: { layout: 'fullscreen' } };
export default meta;

const never = new Promise<never>(() => {});
const pick = async () => [{ uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg', size: 10 }];
const upload = { copy: PT_BR_UPLOAD_BUTTON_COPY, pickFiles: pick, onSelect: () => never };
const nowhere = {} as { href: string };

const CASES: Array<[string, React.ReactElement]> = [
  ['upload', <UploadButton {...upload} label="Enviar foto" />],
  ['upload-off', <UploadButton {...upload} label="Enviar recibo" disabled />],
  ['uploading', <UploadButton {...upload} label="Enviar logo" />],
  ['filter', <FilterTrigger open={false} onOpenChange={() => undefined} />],
  ['link', <Link to="/mesas">Ver mesas</Link>],
  ['boxlink', <BoxLink to="/salao"><Text>Ir ao salão</Text></BoxLink>],
  ['boxlink-nowhere', <BoxLink {...nowhere}><Text>Salão sem endereço</Text></BoxLink>],
  ['avatar', <UserAvatar name="Ana Lima" />],
  ['avatar-press', <UserAvatar name="Bia Souza" onClick={() => undefined} />],
  ['icon', <AnimatedIcon><Icon glyph={PrintOutlined} /></AnimatedIcon>],
  ['icon-press', <AnimatedIcon onClick={() => undefined}><Icon glyph={PrintOutlined} /></AnimatedIcon>],
];

export const All: StoryObj = {
  render: () => (
    <PortalHost>
      <RecordingRouter>
      <Box p={2}>
        <Stack gap={1}>
          {CASES.map(([name, control]) => (
            <Stack key={name} gap={1}>
              <Button variant="text" dataTestId={`mark-${name}`}>{name}</Button>
              <Box p={1}>
                <Tooltip title="Dica da mesa 4" dataTestId={name}>{control}</Tooltip>
              </Box>
            </Stack>
          ))}
          <Button variant="text" dataTestId="mark-end">fim</Button>
        </Stack>
      </Box>
      </RecordingRouter>
    </PortalHost>
  ),
};
