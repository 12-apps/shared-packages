import * as React from 'react';

import StorefrontOutlined from '../../../../icons/glyphs/StorefrontOutlined';
import { Icon } from '../../../../icons/Icon';
import { Box } from '../../../layout/Box/Box';
import { Text } from '../../../typography/Text/Text';
import { HEADER_CONTROL, type HeaderControlRung } from '../HeaderButton.metrics';

/** One rung of the header-control token, drawn: the control's box and the glyph inside it. */
function Rung({ name, rung }: { name: string; rung: HeaderControlRung }): React.JSX.Element {
  return (
    <Box direction="row" gap={1.5} align="center">
      <Box width={rung.size} height={rung.size} bordered borderColor="divider" radius="sm" align="center" justify="center" dataTestId={`control-${name}`}>
        <Icon glyph={StorefrontOutlined} size={rung.glyph} dataTestId={`glyph-${name}`} />
      </Box>
      <Text size="sm">{`${name}: ${rung.size} px, glyph ${rung.glyph} px`}</Text>
    </Box>
  );
}

/** Both rungs of {@link HEADER_CONTROL}, the wide one and the narrowest phones' (`xxs`). */
export function HeaderControlRungs(): React.JSX.Element {
  return (
    <Box direction="column" gap={2}>
      <Rung name="wide" rung={HEADER_CONTROL} />
      <Rung name="xxs" rung={HEADER_CONTROL.xxs} />
    </Box>
  );
}
