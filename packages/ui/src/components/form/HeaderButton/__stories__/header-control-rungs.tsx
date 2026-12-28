import MuiBox from '@mui/material/Box/index.js';
import * as React from 'react';

import StorefrontOutlined from '../../../../icons/glyphs/StorefrontOutlined';
import { Icon } from '../../../../icons/Icon';
import { Box } from '../../../layout/Box/Box';
import { sxRem } from '../../../../tokens/scales';
import { Text } from '../../../typography/Text/Text';
import { HEADER_CONTROL, type HeaderControlRung } from '../HeaderButton.metrics';

/** One rung of the header-control token, drawn: the control's box and the glyph inside it. */
function Rung({ name, rung }: { name: string; rung: HeaderControlRung }): React.JSX.Element {
  return (
    <Box direction="row" gap={1.5} align="center">
      {/* Sized through the theme (rem), so the drawing follows a density mode as the shell does.
          border-box: the native Storybook has no CssBaseline, so content-box would add the 1px border to each side (46). */}
      <MuiBox
        data-testid={`control-${name}`}
        sx={{ boxSizing: 'border-box', width: sxRem(rung.size), height: sxRem(rung.size), display: 'flex', alignItems: 'center', justifyContent: 'center', border: 1, borderColor: 'divider', borderRadius: 1 }}
      >
        {/* The glyph's size, in rem, set on the svg itself: Icon's own sizes are a scale, never this px.
            width and height, not only fontSize: the native Icon (react-native-svg) draws in px, not em. */}
        <MuiBox component="span" sx={{ display: 'inline-flex', '& svg': { width: sxRem(rung.glyph), height: sxRem(rung.glyph), fontSize: sxRem(rung.glyph), verticalAlign: 'top' } }}>
          <Icon glyph={StorefrontOutlined} size="text" dataTestId={`glyph-${name}`} />
        </MuiBox>
      </MuiBox>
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
