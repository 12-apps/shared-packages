import React, { useCallback, useState } from 'react';
import { Pressable, Text as RNText, View, type LayoutChangeEvent } from 'react-native';

import { Progress } from '../../data-display/Progress/Progress.native';
import { Button } from '../../form/Button/Button.native';
import { Icon } from '../../../icons/Icon.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { SEQUENCE_METRICS as M } from './SequenceResolver.metrics';
import { handleStyle, headerRowStyle, headerStartStyle, stepLabelStyle, titleStyle } from './SequenceResolver.look.native';
import { ResolverTitle } from './SequenceResolver.parts.native';
import type { SequenceHeaderScreen } from './SequenceResolver.run';

/** The glyph in the close button; its target is `closeSize` around it. */
const CLOSE_GLYPH = 24;

/**
 * Back and "Ver todos (N)" as the web draws them: its header styles them by
 * `sx`, which takes the place of the Button's size rules, so the web shows
 * MUI's own text button — 14px type, 8px each side, 36.5px tall, a 20px
 * chevron — not the `md` size. Measured on both renderers at a 310px header:
 * native `md` (16px type, 16px each side) left the step label 3px.
 */
const HEADER_TEXT = { size: 'sm', paddingX: 8, minHeight: 36.5, glyph: 20 } as const;

/** Its height: the web's 36.5px on a pointer, the 44px target on a phone (this style sits over `minTapHeight`). */
const textHeight = (touch: boolean): number => (touch ? M.touchTarget : HEADER_TEXT.minHeight);

export interface HeaderProps extends SequenceHeaderScreen<RNText> {
  touch: boolean;
  closeLabel: string;
  onClose: () => void;
  progressLabel: string;
  testId: string;
}

type Part = Pick<HeaderProps, 'touch' | 'testId'>;

function Bar({ progress, progressLabel, testId }: Pick<HeaderProps, 'progress' | 'progressLabel' | 'testId'>): React.JSX.Element {
  return (
    <Progress variant="linear" size="md" color="warning" value={progress} aria-label={progressLabel} dataTestId={`${testId}-progress`} />
  );
}

/** Close: 40px on a pointer, 44px on a phone, the glyph in the secondary ink. */
function CloseButton({ touch, closeLabel, onClose, testId }: Part & Pick<HeaderProps, 'closeLabel' | 'onClose'>) {
  const theme = useUiTheme();
  const size = touch ? M.closeSize.touch : M.closeSize.pointer;
  return (
    <Pressable
      role="button"
      aria-label={closeLabel}
      onPress={onClose}
      testID={`${testId}-close`}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        backgroundColor: pressed ? theme.palette.action.hover : undefined,
      })}
    >
      <Icon name="Close" size={CLOSE_GLYPH} color={theme.palette.text.secondary} />
    </Pressable>
  );
}

/** "‹ Back"; `iconOnly` on a narrow see-all chrome: the chevron alone, a 44px target. */
function BackButton({ back, touch, testId, iconOnly = false }: Part & { back: NonNullable<HeaderProps['back']>; iconOnly?: boolean }) {
  const square = iconOnly
    ? { width: M.touchTarget, height: M.touchTarget, paddingHorizontal: 0 }
    : { paddingHorizontal: HEADER_TEXT.paddingX, minHeight: textHeight(touch) };
  return (
    <Button
      variant="text"
      color="primary"
      size={HEADER_TEXT.size}
      icon={<Icon name="ChevronLeft" size={HEADER_TEXT.glyph} />}
      aria-label={back.accessible ?? back.label}
      onClick={back.onClick}
      disabled={back.disabled}
      minTapHeight={touch ? M.touchTarget : undefined}
      dataTestId={`${testId}-back`}
      style={square}
    >
      {iconOnly ? undefined : back.label}
    </Button>
  );
}

function StepLabel({ label, testId, wraps }: { label: string; testId: string; wraps: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <RNText
      numberOfLines={wraps ? undefined : 1}
      style={[stepLabelStyle(theme), { flexShrink: 1, minWidth: 0 }]}
      testID={`${testId}-step-label`}
    >
      {label}
    </RNText>
  );
}

/**
 * The header every resolver had before "Ver todos": Back and the label (which
 * wraps on a narrow sheet rather than squeeze) and close, the bar under them.
 * Over the overview the title takes the label's place.
 */
function PlainHeader(props: HeaderProps): React.JSX.Element {
  const { label, back, testId, title } = props;
  const theme = useUiTheme();
  return (
    <>
      <View style={headerRowStyle(theme)}>
        <View style={headerStartStyle(theme)}>
          {back ? <BackButton back={back} touch={props.touch} testId={testId} /> : null}
          {title ? (
            <ResolverTitle ref={title.ref} id={title.id} style={titleStyle(theme, M.overviewTitle, 1.3)}>
              {title.text}
            </ResolverTitle>
          ) : (
            <StepLabel label={label} testId={testId} wraps />
          )}
        </View>
        <CloseButton {...props} />
      </View>
      <Bar {...props} />
    </>
  );
}

/** The see-all chrome's width, measured; narrow at `narrowChrome` and under. */
function useNarrowChrome(): [boolean, (event: LayoutChangeEvent) => void] {
  const [narrow, setNarrow] = useState(false);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setNarrow(event.nativeEvent.layout.width <= M.narrowChrome);
  }, []);
  return [narrow, onLayout];
}

/**
 * The header of a run with "Ver todos (N)": Back · label · "Ver todos (N)" ·
 * close on one line, the bar under it. On a narrow chrome Back is its chevron
 * alone and the label takes its own line under the bar, whole. On a phone
 * (`touch`, under 600px) the label takes that line too, so it is never cut.
 */
function SeeAllHeader(props: HeaderProps & { seeAll: NonNullable<HeaderProps['seeAll']> }): React.JSX.Element {
  const { touch, label, back, testId, seeAll } = props;
  const theme = useUiTheme();
  const [narrow, onLayout] = useNarrowChrome();
  const ownLine = narrow || touch;
  const gap = theme.spacing(1.5);
  return (
    <View onLayout={onLayout} testID={`${testId}-header`} style={{ gap: theme.spacing(2.25), minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {back ? (
          <View style={{ marginRight: narrow ? 0 : theme.spacing(0.75) }}>
            <BackButton back={back} touch={touch} testId={testId} iconOnly={narrow} />
          </View>
        ) : null}
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          {ownLine ? null : <StepLabel label={label} testId={testId} wraps={false} />}
        </View>
        <Button
          variant="text"
          color="primary"
          size={HEADER_TEXT.size}
          onClick={seeAll.onClick}
          disabled={seeAll.disabled}
          minTapHeight={touch ? M.touchTarget : undefined}
          dataTestId={`${testId}-see-all`}
          style={{ marginLeft: gap, flexShrink: 0, paddingHorizontal: HEADER_TEXT.paddingX, minHeight: textHeight(touch) }}
        >
          {seeAll.label}
        </Button>
        <View style={{ marginLeft: gap }}>
          <CloseButton {...props} />
        </View>
      </View>
      <Bar {...props} />
      {ownLine ? (
        <View style={{ marginTop: -theme.spacing(1.25) }}>
          <StepLabel label={label} testId={testId} wraps />
        </View>
      ) : null}
    </View>
  );
}

/** The drag handle (phone), the header row and the progress bar. */
export function SequenceHeader(props: HeaderProps): React.JSX.Element {
  const { touch, testId, seeAll } = props;
  const theme = useUiTheme();
  return (
    <>
      {touch ? <View aria-hidden style={handleStyle(theme)} testID={`${testId}-handle`} /> : null}
      {seeAll ? <SeeAllHeader {...props} seeAll={seeAll} /> : <PlainHeader {...props} />}
    </>
  );
}
