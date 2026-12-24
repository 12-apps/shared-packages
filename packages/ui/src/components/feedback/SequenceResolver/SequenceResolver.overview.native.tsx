import type * as React from 'react';
import { Text as RNText, View } from 'react-native';

import { Button } from '../../form/Button/Button.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import {
  actionStyle,
  categoryDescriptionStyle,
  categoryLabelStyle,
  overviewFooterStyle,
  overviewRowStyle,
  overviewTextStyle,
} from './SequenceResolver.look.native';
import { useFocusOnScreen } from './SequenceResolver.parts.native';
import type { SequenceOverviewCategory } from './SequenceResolver.types.native';

interface OverviewProps {
  categories: SequenceOverviewCategory[];
  /** Per category: false when none of its problems is left unanswered. */
  canPick: (category: SequenceOverviewCategory) => boolean;
  onPick: (category: SequenceOverviewCategory) => void;
  pickLabel: string;
  continueLabel: string;
  onContinue: () => void;
  titleRef: React.RefObject<RNText | null>;
  touch: boolean;
  testId: string;
}

/**
 * "Ver todos" inside the run: each kind and a pick that jumps there, then
 * "continue in sequence" back to the step it left. The title is in the header
 * row (it names the dialog); focus goes to it on open.
 */
export function SequenceOverviewBody(props: OverviewProps): React.JSX.Element {
  const { categories, canPick, onPick, pickLabel, continueLabel, onContinue, titleRef, touch, testId } = props;
  const theme = useUiTheme();
  useFocusOnScreen('overview', titleRef, titleRef);
  return (
    <View testID={`${testId}-overview`}>
      <View role="list">
        {categories.map((category, index) => (
          <View role="listitem" key={`${index}-${category.label}`} style={overviewRowStyle(theme)}>
            <View style={overviewTextStyle}>
              <RNText style={categoryLabelStyle(theme)}>{category.label}</RNText>
              {category.description ? <RNText style={categoryDescriptionStyle(theme)}>{category.description}</RNText> : null}
            </View>
            <Button
              variant="outline"
              color="primary"
              size="md"
              wrapLabel
              onClick={() => onPick(category)}
              disabled={!canPick(category)}
              aria-label={`${pickLabel}: ${category.label}`}
              style={actionStyle(touch, false)}
              dataTestId={`${testId}-overview-pick-${index}`}
            >
              {pickLabel}
            </Button>
          </View>
        ))}
      </View>
      <View style={overviewFooterStyle(theme)}>
        <Button variant="solid" color="primary" size="md" wrapLabel onClick={onContinue} style={actionStyle(touch, false)} dataTestId={`${testId}-continue`}>
          {continueLabel}
        </Button>
      </View>
    </View>
  );
}
