import React from 'react';
import { Platform, View } from 'react-native';

import { plainText } from '../../../platform/text-children';
import type { UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { TABLE_INK } from './Table.ink';
import { TABLE_DENSITY_METRICS } from './Table.metrics';
import type { TableDensity } from './Table.types.native';
import { callerContent } from './TableParts.native';

const dp = (theme: UiTheme, design: number): number => design * theme.density.factor;

/**
 * The heading over a section's rows, the width of the table. A browser hears
 * a header cell, as the web's `<th scope="colgroup">`; a device, which has no
 * table roles, a heading it can jump to. Words are read as one element; a node
 * is not, which would put what it holds, a button say, out of reach.
 */
export const SectionHeading: React.FC<{
  theme: UiTheme;
  density: TableDensity;
  title: React.ReactNode;
  testID: string;
}> = ({ theme, density, title, testID }) => {
  const { cellPadding, fontSize } = TABLE_DENSITY_METRICS[density];
  const text = plainText(title);
  const device = Platform.OS !== 'web';
  return (
    <Box testID={testID} role="row" bg={TABLE_INK.sectionBg} bordered="bottom" borderColor={TABLE_INK.rule}>
      <View
        role={device ? 'heading' : 'columnheader'}
        accessible={(device && text !== null) || undefined}
        style={{ paddingVertical: dp(theme, cellPadding[0]), paddingHorizontal: dp(theme, cellPadding[1]) }}
      >
        {text === null ? (
          callerContent(title, theme, density)
        ) : (
          <Text weight="semibold" color={TABLE_INK.sectionText} size={fontSize}>
            {text}
          </Text>
        )}
      </View>
    </Box>
  );
};
