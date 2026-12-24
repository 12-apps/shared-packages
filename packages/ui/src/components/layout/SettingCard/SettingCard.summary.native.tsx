import * as React from 'react';
import { Platform, Pressable, Text as RNText, View, type TextProps, type ViewStyle } from 'react-native';

import { descriptionLook } from './SettingCard.look.native';
import { SETTING_CARD, SUMMARY_MAX_LINES } from './SettingCard.metrics';
import { partTestId } from './SettingCard.part-id';
import { OWN_TOUCH } from './SettingCard.tap.native';
import { Icon } from '../../../icons/Icon.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { watchSize } from '../../../platform/laid-out-size.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { InteractiveTooltip } from '../../data-display/InteractiveTooltip/InteractiveTooltip.native';

/** The two heights a browser gives a clamped box, typed by hand: this code is checked with no DOM. */
interface ClampedBox {
  scrollHeight: number;
  clientHeight: number;
}

interface SummaryTextProps {
  id?: string;
  summary: React.ReactNode;
  testId: string | undefined;
  /** Two lines at most, instead of the whole text. */
  clamp: boolean;
  onCut: (cut: boolean) => void;
  /** Said by a control already, so no stop of its own. */
  spoken?: Pick<TextProps, 'accessible' | 'importantForAccessibility'>;
}

/** In a browser: whether the clamped text is taller than its box, before that frame is seen and at every new width. */
function useBrowserCut({ words, clamp, onCut }: { words: string | null; clamp: boolean; onCut: (cut: boolean) => void }) {
  const box = React.useRef<React.ComponentRef<typeof RNText>>(null);
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !clamp || words === null) return undefined;
    const node = box.current as unknown as (ClampedBox & View) | null;
    if (!node) return undefined;
    const measure = (): void => onCut(node.scrollHeight > node.clientHeight + 1);
    measure();
    return watchSize(node, measure);
  }, [words, clamp, onCut]);
  return box;
}

/**
 * On a device: the same text again, unseen and with no limit. A text with
 * `numberOfLines` reports only the lines it draws on iOS, so the one that is
 * read cannot say that it was cut.
 */
function LineCounter({ words, theme, onCut }: { words: string; theme: UiTheme; onCut: (cut: boolean) => void }): React.JSX.Element {
  return (
    <View aria-hidden style={UNSEEN}>
      <RNText style={descriptionLook(theme)} onTextLayout={(event) => onCut(event.nativeEvent.lines.length > SUMMARY_MAX_LINES)}>
        {words}
      </RNText>
    </View>
  );
}

/** A setting's explanation: text cut at two lines, or a node, which is always whole. */
export function SummaryText({ id, summary, testId, clamp, onCut, spoken }: SummaryTextProps): React.JSX.Element {
  const theme = useUiTheme();
  const words = plainText(summary);
  const box = useBrowserCut({ words, clamp, onCut });
  const testID = partTestId(testId, 'summary');
  if (words === null) return <View id={id} testID={testID}>{renderTextChildren(summary, descriptionLook(theme))}</View>;
  const text = (
    <RNText {...spoken} ref={box} id={id} testID={testID} style={descriptionLook(theme)} numberOfLines={clamp ? SUMMARY_MAX_LINES : undefined}>
      {words}
    </RNText>
  );
  if (!clamp || Platform.OS === 'web') return text;
  return (
    <View>
      {text}
      <LineCounter words={words} theme={theme} onCut={onCut} />
    </View>
  );
}

/** The [i] beside a title while its summary is cut: a press pins the whole text, and the next one lets it go. */
function SummaryInfo({ label, summary, testId }: { label: string; summary: React.ReactNode; testId: string | undefined }): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <View {...OWN_TOUCH} style={INFO_BOX}>
      <InteractiveTooltip
        variant="light"
        size="sm"
        maxWidth={SETTING_CARD.infoMaxWidth}
        hoverContent={summary}
        pinnedContent={summary}
        dataTestId={partTestId(testId, 'info')}
      >
        <Pressable role="button" aria-label={label} {...handlers} style={[INFO_TARGET, focused ? focusRing(theme) : null]}>
          <Icon name="InfoOutlined" size="xs" color={theme.palette.text.secondary} />
        </Pressable>
      </InteractiveTooltip>
    </View>
  );
}

/**
 * What to give the {@link SummaryText}, and the [i] for the title row while it
 * is cut: `null` when there is no summary, it fits, or `show` is false (an open
 * card). A host's `titleAction` owns that slot, so there the text stays whole.
 */
export function useSummaryInfo({ summary, show = true, titleAction, label, testId }: {
  summary: React.ReactNode;
  show?: boolean;
  titleAction?: React.ReactNode;
  label: string;
  testId: string | undefined;
}) {
  const [cut, setCut] = React.useState(false);
  const clamp = !titleAction;
  const visible = show && clamp && cut && summary != null && plainText(summary) !== null;
  return {
    text: { summary, testId, clamp, onCut: setCut },
    info: visible ? <SummaryInfo label={label} summary={summary} testId={testId} /> : null,
  };
}

const UNSEEN: ViewStyle = { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, pointerEvents: 'none' };

/** The target's extra size, handed back, so the title row keeps its height. */
const INFO_BOX: ViewStyle = { marginVertical: SETTING_CARD.infoTapMarginBlock, marginHorizontal: SETTING_CARD.infoTapMarginInline };

const INFO_TARGET: ViewStyle = {
  alignItems: 'center',
  justifyContent: 'center',
  width: SETTING_CARD.infoTapTarget,
  height: SETTING_CARD.infoTapTarget,
  borderRadius: SETTING_CARD.infoTapTarget / 2,
};

const focusRing = (theme: UiTheme): ViewStyle => ({
  outlineStyle: 'solid',
  outlineWidth: SETTING_CARD.infoFocusRingWidth,
  outlineOffset: SETTING_CARD.infoFocusRingOffset,
  outlineColor: theme.palette.primary.main,
});
