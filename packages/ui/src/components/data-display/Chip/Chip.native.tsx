import * as React from 'react';
import {
  Image,
  Pressable,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { chipKeyAction, chipRole, isClickable, makeTestId } from './Chip.helpers';
import {
  chipAvatarStyle,
  chipContainerStyle,
  chipDeleteSlotStyle,
  chipInlineStyle,
  chipLabelType,
  chipLabelStyle,
  chipLeadingSlotStyle,
  chipMetrics,
  chipPaint,
  chipTapSlop,
  chipWrapStyle,
  type ChipPaint,
} from './Chip.look.native';
import { chipMuiSize, type ChipSizeMetrics } from './Chip.metrics';
import type { ChipProps, ChipVariant } from './Chip.types.native';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { Icon } from '../../../icons/Icon.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { boxPresses, type TakesTooltipPress } from '../../../platform/tooltip-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { webKeyDown, type WebKeyHandler } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { renderTextChildren } from '../../../platform/text-children';

interface SlotArgs {
  metrics: ChipSizeMetrics;
  variant: ChipVariant;
}

/**
 * The leading slot. MUI restyles the icon ELEMENT through a class — 24px, or
 * 18px when small — which a native renderer cannot do to an arbitrary node, so
 * the slot carries the margins and the glyph keeps the size it was given. The
 * house `Icon` takes the chip's icon colour unless it states its own.
 */
function LeadingSlot({
  metrics,
  variant,
  avatar,
  avatarSrc,
  icon,
  ink,
  testID,
}: SlotArgs &
  Pick<ChipProps, 'avatar' | 'avatarSrc' | 'icon'> & {
    /** The icon's colour, as the web's `.MuiChip-icon`. */
    ink: string;
    testID: string;
  }): React.JSX.Element | null {
  if (avatar) {
    return <View style={chipLeadingSlotStyle(metrics, variant, 'avatar')}>{avatar}</View>;
  }
  if (avatarSrc) {
    return (
      <View style={chipLeadingSlotStyle(metrics, variant, 'avatar')}>
        <Image
          source={{ uri: avatarSrc }}
          style={chipAvatarStyle(metrics)}
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }
  if (icon) {
    return (
      <View style={chipLeadingSlotStyle(metrics, variant, 'icon')} testID={testID}>
        {renderTextChildren(inkedIcon(icon, ink), { color: ink })}
      </View>
    );
  }
  return null;
}

/** MUI's `deleteIcon`: the `Cancel` glyph, pressable, tucked under the label. */
function DeleteSlot({
  metrics,
  variant,
  color,
  onDelete,
  deleteLabel = EN_US_COMMON_LABELS.delete,
  disabled,
  testID,
}: SlotArgs & {
  color: string;
  deleteLabel?: string;
  onDelete?: () => void;
  disabled?: boolean;
  testID: string;
}): React.JSX.Element {
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={deleteLabel}
      disabled={disabled}
      onPress={onDelete}
      style={chipDeleteSlotStyle(metrics, variant)}
    >
      <Icon name="Cancel" size={metrics.deleteSize} color={color} />
    </Pressable>
  );
}

interface ChipBodyProps extends SlotArgs {
  paint: ChipPaint;
  label: string;
  avatar?: ChipProps['avatar'];
  avatarSrc?: string;
  icon?: ChipProps['icon'];
  deletable?: boolean;
  disabled?: boolean;
  onDelete?: () => void;
  deleteLabel?: string;
  weight?: ChipProps['weight'];
  labelSize?: number;
  /** `inline`'s label: unpadded, the pill carries the side padding. */
  inlineLabel?: TextStyle;
  /** `wrapLabel`'s label, on as many lines as it takes. */
  wrappedLabel?: TextStyle;
  idFor: (suffix: string) => string;
}

/** Everything inside the pill: the leading slot, the label, the delete button. */
function ChipBody({
  metrics,
  variant,
  paint,
  label,
  avatar,
  avatarSrc,
  icon,
  deletable,
  disabled,
  onDelete,
  deleteLabel,
  weight,
  labelSize,
  inlineLabel,
  wrappedLabel,
  idFor,
}: ChipBodyProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <>
      {paint.edge ? <View testID={idFor('edge')} style={[paint.edge, { pointerEvents: 'none' }]} /> : null}
      <LeadingSlot
        metrics={metrics}
        variant={variant}
        avatar={avatar}
        avatarSrc={avatarSrc}
        icon={icon}
        ink={paint.iconColor}
        testID={idFor('icon')}
      />
      <RNText
        testID={idFor('label')}
        numberOfLines={wrappedLabel ? undefined : 1}
        style={[chipLabelStyle(theme, metrics, variant), paint.label, chipLabelType(weight, labelSize), wrappedLabel, inlineLabel]}
      >
        {label}
      </RNText>
      {deletable ? (
        <DeleteSlot
          metrics={metrics}
          variant={variant}
          color={paint.deleteColor}
          onDelete={onDelete}
          deleteLabel={deleteLabel}
          disabled={disabled}
          testID={idFor('delete')}
        />
      ) : null}
    </>
  );
}

interface KeyDownArgs {
  role: 'option' | 'button' | undefined;
  disabled?: boolean;
  deletable?: boolean;
  selectable?: boolean;
  /** Whether the chip acts at all, under either handler spelling. */
  acts?: unknown;
  onClick?: () => void;
  onDelete?: () => void;
}

/**
 * The half of the chip's keyboard contract react-native-web does NOT already
 * cover. Its `Pressable` turns Enter into a press on any role, and Space into
 * one only on a `button` role (`isValidKeyPress`) — so a selectable chip, which
 * is an `option`, needs Space wiring here, and Delete/Backspace is never its.
 * On a device none of this is ever called.
 */
function makeChipKeyDown(args: KeyDownArgs): WebKeyHandler {
  return (event) => {
    const action = chipKeyAction(event.key, { ...args, onClick: args.acts });
    if (action === null) return;
    if (action === 'delete') {
      event.preventDefault();
      args.onDelete?.();
      return;
    }
    if (event.key === 'Enter' || args.role === 'button') return;
    event.preventDefault();
    args.onClick?.();
  };
}

interface LookArgs {
  variant: ChipVariant;
  size: NonNullable<ChipProps['size']>;
  color: NonNullable<ChipProps['color']>;
  selected?: boolean;
  dashed?: boolean;
  disabled?: boolean;
  inline?: boolean;
  wrapLabel?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The pill's numbers, its paint, and its container style: the variant's, `inline`'s over it, the caller's, and a press's ground last. */
function chipLook(theme: ReturnType<typeof useUiTheme>, a: LookArgs) {
  const metrics = chipMetrics(chipMuiSize(a.size));
  const inlined = a.inline ? chipInlineStyle(a.variant, Boolean(a.wrapLabel)) : null;
  const paint = chipPaint(theme, a.variant, a.color, Boolean(a.selected), a.dashed, a.inline, inlined?.container.borderRadius);
  const wrapped = a.wrapLabel ? chipWrapStyle(metrics, Boolean(a.inline)) : null;
  const pill = (pressed: boolean): StyleProp<ViewStyle> => [
    chipContainerStyle(metrics, Boolean(a.disabled)),
    wrapped?.container,
    paint.container,
    inlined?.container,
    pressed && paint.pressedRing,
    a.style,
    pressed && paint.pressed,
  ];
  return { metrics, paint, pill, inlineLabel: inlined?.label, wrappedLabel: wrapped?.label };
}

/** What a press does: both handler spellings, then a tooltip's. */
const chipPress =
  (onClick: ChipProps['onClick'], onPress: ChipProps['onPress'], tooltipPress: TakesTooltipPress['tooltipPress']) =>
  (event: GestureResponderEvent): void => {
    onClick?.();
    onPress?.(event);
    tooltipPress?.onPress();
  };

/**
 * The native `Chip`: MUI's pill on a `Pressable`, reachable by keyboard only
 * when it acts — which is the same rule MUI applies through `clickable`.
 */
export const Chip = React.forwardRef<View, ChipProps>((props, ref) => {
  const {
    label,
    variant = 'filled',
    size = 'md',
    color = 'primary',
    avatarSrc,
    avatar,
    icon,
    selected,
    selectable,
    deletable,
    disabled,
    onClick,
    onPress,
    onDelete,
    deleteLabel,
    tapFloor,
    weight,
    labelSize,
    wrapLabel,
    inline,
    dashed,
    dataTestId,
    testID,
    style,
    tooltipPress,
    ...rest
  } = props as ChipProps & TakesTooltipPress;
  const theme = useUiTheme();
  const chipId = testID ?? dataTestId;
  const { metrics, paint, pill, inlineLabel, wrappedLabel } = chipLook(theme, { variant, size, color, selected, dashed, disabled, inline, wrapLabel, style });
  const acts = onClick ?? onPress;
  const clickable = isClickable(disabled, acts, selectable);
  const role = chipRole(selectable, acts);

  const press = chipPress(onClick, onPress, tooltipPress);

  return (
    <Pressable
      ref={ref}
      testID={chipId || 'chip'}
      role={role}
      aria-selected={selectable ? selected : undefined}
      disabled={disabled}
      // MUI makes only a clickable chip keyboard-reachable; react-native-web
      // would otherwise give every Pressable a tab stop.
      tabIndex={clickable ? 0 : -1}
      {...boxPresses(clickable ? press : undefined, tooltipPress)}
      hitSlop={chipTapSlop(metrics, tapFloor, clickable)}
      {...webKeyDown(
        makeChipKeyDown({ role, disabled, deletable, selectable, acts, onClick, onDelete }),
      )}
      style={(state) => pill(state.pressed && clickable)}
      {...rest}
    >
      {(state) => (
        <ChipBody
          metrics={metrics}
          variant={variant}
          paint={state.pressed && clickable ? { ...paint, ...paint.pressedInk } : paint}
          label={label}
          avatar={avatar}
          avatarSrc={avatarSrc}
          icon={icon}
          deletable={deletable}
          disabled={disabled}
          onDelete={onDelete}
          deleteLabel={deleteLabel}
          weight={weight}
          labelSize={labelSize}
          inlineLabel={inlineLabel}
          wrappedLabel={wrappedLabel}
          idFor={makeTestId(chipId)}
        />
      )}
    </Pressable>
  );
});

(Chip as NoPressRuled<ChipProps>).readsWhenOffAs = ({ selectable, selected }) => (selectable ? { 'aria-selected': Boolean(selected) } : {});
Chip.displayName = 'Chip';
(Chip as InlineLevel).inlineLevel = true;
