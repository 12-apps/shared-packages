import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { FACT_LIST_STACK_BELOW } from './FactList.base';
import { FACT_LIST_COLUMN_GAP, FACT_LIST_ROW_GAP, FACT_LIST_STACKED_GAP, factListStacks } from './FactList.metrics';
import type { FactListProps } from './FactList.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/Text.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { renderTextRuns } from '../../../platform/text-children';
import { ownWords } from '../../../platform/words-around';

/**
 * The native `FactList`: Yoga has no grid, so the list measures itself and
 * its labels. Wide, each pair is a row whose label cell is as wide as the
 * widest label measured; stacked (and before the first measure), each value
 * sits under its label.
 */
export const FactList: React.FC<FactListProps> = ({ facts, stackBelow = FACT_LIST_STACK_BELOW, ...testIdProps }) => {
  const theme = useUiTheme();
  const [width, setWidth] = React.useState<number | null>(null);
  const [labels, setLabels] = React.useState<Readonly<Record<string, number>>>({});
  const stacked = factListStacks(width, stackBelow);
  const labelWidth = Math.max(0, ...Object.values(labels));
  const measureLabel = (key: string) => (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    setLabels((was) => (was[key] === measured ? was : { ...was, [key]: measured }));
  };
  return ownWords(
    <View
      role="list"
      testID={resolveTestId(testIdProps)}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ gap: theme.spacing(FACT_LIST_ROW_GAP) }}
    >
      {facts.map((fact) => (
        <View
          key={fact.key}
          role="listitem"
          style={
            stacked
              ? { gap: theme.spacing(FACT_LIST_STACKED_GAP) }
              : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(FACT_LIST_COLUMN_GAP) }
          }
        >
          <View style={stacked || labelWidth === 0 ? undefined : { width: labelWidth }}>
            <View style={{ alignSelf: 'flex-start' }} onLayout={measureLabel(fact.key)}>
              <Text variant="body" size="sm" color="secondary">
                {fact.label}
              </Text>
            </View>
          </View>
          <View style={stacked ? undefined : { flex: 1, minWidth: 0 }} testID={fact.dataTestId}>
            {renderTextRuns(fact.value, (run, key) => (
              <Text key={key} variant="body">
                {run}
              </Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
};

(FactList as InlineLevel).inlineLevel = false;
