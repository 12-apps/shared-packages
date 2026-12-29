import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { visibleItems, type AppHeaderIdentityBaseProps, type AppHeaderStatusBaseProps } from './AppHeader.base';
import { AppHeaderBrand } from './AppHeader.brand.native';
import { OneLine } from './AppHeader.line.native';
import {
  CHEVRON_OPACITY,
  CHEVRON_PX,
  DOT_PX,
  SKELETON_PX,
  SKELETON_TITLE_RATIO,
  TITLE_LINE_HEIGHT,
  TITLE_PX,
} from './AppHeader.metrics';
import { slotCells } from './AppHeader.slot.native';
import { Icon } from '../../../icons/Icon.native';
import KeyboardArrowDown from '../../../icons/glyphs/KeyboardArrowDown';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { tapReach } from '../../../platform/tap-reach';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { PT_BR_APP_HEADER_LABELS } from '../../../copy/pt-BR/app-header';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { Skeleton } from '../../layout/Skeleton/Skeleton.native';

/** The ink and type of the quieter lines. */
const quiet = (theme: UiTheme) => ({ ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary });

/** The ink and type of a caller's bare words. */
const bodyText = (theme: UiTheme) => ({ ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary });

/** The native state line: the tone's dot, then the segments as one sentence. */
export function AppHeaderStatus({
  tone,
  items,
  separator = '·',
  dataTestId = 'app-header-status',
}: AppHeaderStatusBaseProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const visible = visibleItems(items);
  if (visible.length === 0) return null;
  return (
    <View testID={dataTestId} style={[styles.line, { gap: theme.spacing(0.75) }]}>
      {tone ? (
        <View
          aria-hidden
          testID={`${dataTestId}-dot`}
          style={[styles.dot, { backgroundColor: theme.palette[tone].main }]}
        />
      ) : null}
      <OneLine parts={visible} separator={separator} style={quiet(theme)} />
    </View>
  );
}

AppHeaderStatus.displayName = 'AppHeaderStatus';
(AppHeaderStatus as InlineLevel).inlineLevel = false;

type NameProps = Required<Pick<AppHeaderIdentityBaseProps, 'title' | 'size' | 'disclosed' | 'dataTestId'>> &
  Pick<AppHeaderIdentityBaseProps, 'onDisclose' | 'discloseLabel'>;

/** The name and, when the block opens onto something, the chevron beside it. */
function NameLine({ title, size, onDisclose, disclosed, dataTestId }: NameProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.line, { gap: theme.spacing(0.25) }]}>
      <RNText
        numberOfLines={1}
        testID={`${dataTestId}-title`}
        style={[
          styles.words,
          {
            fontFamily: theme.typography.fontFamily,
            fontSize: TITLE_PX[size],
            fontWeight: '700',
            lineHeight: TITLE_PX[size] * TITLE_LINE_HEIGHT,
            color: theme.palette.text.primary,
          },
        ]}
      >
        {title}
      </RNText>
      {onDisclose ? (
        <View aria-hidden testID={`${dataTestId}-chevron`} style={[styles.chevron, disclosed ? styles.turned : null]}>
          <Icon glyph={KeyboardArrowDown} size={CHEVRON_PX} color={theme.palette.text.primary} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The name row as the button it is with `onDisclose`. Its padding is cancelled
 * by an equal negative margin, so the title starts where the lines under it do,
 * and its press area reaches past it to the height a finger needs.
 */
function DiscloseButton(props: NameProps): React.JSX.Element {
  const { title, size, onDisclose, disclosed, discloseLabel, dataTestId } = props;
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const [hovered, setHovered] = React.useState(false);
  const x = theme.spacing(0.5);
  const y = theme.spacing(0.25);
  const reach = tapReach(TITLE_PX[size] * TITLE_LINE_HEIGHT + 2 * y);
  return (
    <Pressable
      role="button"
      testID={dataTestId}
      aria-label={discloseLabel ?? PT_BR_APP_HEADER_LABELS.disclose(title)}
      aria-expanded={disclosed}
      {...webAria({ 'aria-haspopup': 'dialog' })}
      hitSlop={{ top: reach, bottom: reach }}
      onPress={() => onDisclose?.()}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      {...handlers}
      style={({ pressed }) => [
        {
          paddingHorizontal: x,
          marginHorizontal: -x,
          paddingVertical: y,
          marginVertical: -y,
          borderRadius: theme.radius.md * 1.5,
        },
        pressed || hovered ? { backgroundColor: theme.palette.action.hover } : null,
        focused
          ? { outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2, outlineColor: theme.palette.primary.main }
          : null,
      ]}
    >
      <NameLine {...props} />
    </Pressable>
  );
}

/** The placeholder held while the identity is still resolving; its lines end where the actions begin. */
function IdentitySkeleton({ size, dataTestId }: { size: SizeValue; dataTestId: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={`${dataTestId}-loading`} style={[styles.block, { gap: theme.spacing(1.25) }]}>
      <Skeleton
        variant="rectangular"
        width={SKELETON_PX.mark}
        height={SKELETON_PX.mark}
        borderRadius={theme.radius.md}
      />
      <View style={[styles.column, { gap: theme.spacing(1) }]}>
        <View style={[styles.bone, { width: SKELETON_PX.title }]}>
          <Skeleton variant="text" width="100%" height={TITLE_PX[size] * SKELETON_TITLE_RATIO} />
        </View>
        <View style={[styles.bone, { width: SKELETON_PX.line }]}>
          <Skeleton variant="text" width="100%" height={SKELETON_PX.lineHeight} />
        </View>
      </View>
    </View>
  );
}

type MarkProps = Pick<AppHeaderIdentityBaseProps, 'title' | 'mark' | 'logoUrl' | 'seedColor'> &
  Required<Pick<AppHeaderIdentityBaseProps, 'size' | 'dataTestId'>>;

/** The caller's own mark, or the business's logo or initials. */
function IdentityMark({ title, mark, logoUrl, seedColor, size, dataTestId }: MarkProps): React.JSX.Element {
  const theme = useUiTheme();
  if (mark != null) return <>{slotCells(mark, bodyText(theme))}</>;
  return (
    <AppHeaderBrand name={title} logoUrl={logoUrl} seedColor={seedColor} size={size} dataTestId={`${dataTestId}-brand`} />
  );
}

/**
 * The native identity: the mark, then the name row over the quieter lines. With
 * `onDisclose` the name row is a button, and only that row: `subtitle` and
 * `status` are its siblings, so a control in them is not inside another one.
 */
export function AppHeaderIdentity({
  title,
  subtitle,
  status,
  mark,
  logoUrl,
  seedColor,
  onDisclose,
  disclosed = false,
  discloseLabel,
  loading = false,
  size = 'md',
  dataTestId = 'app-header-identity',
}: AppHeaderIdentityBaseProps): React.JSX.Element {
  const theme = useUiTheme();
  if (loading) return <IdentitySkeleton size={size} dataTestId={dataTestId} />;

  const name = { title, size, onDisclose, disclosed, discloseLabel, dataTestId };
  return (
    <View testID={onDisclose ? undefined : dataTestId} style={[styles.block, { gap: theme.spacing(1.25) }]}>
      <IdentityMark
        title={title}
        mark={mark}
        logoUrl={logoUrl}
        seedColor={seedColor}
        size={size}
        dataTestId={dataTestId}
      />
      <View style={[styles.column, { gap: theme.spacing(0.25) }]}>
        {onDisclose ? <DiscloseButton {...name} /> : <NameLine {...name} />}
        {subtitle ? <OneLine parts={[subtitle]} style={quiet(theme)} /> : null}
        {status ? renderTextChildren(status, bodyText(theme)) : null}
      </View>
    </View>
  );
}

AppHeaderIdentity.displayName = 'AppHeaderIdentity';
(AppHeaderIdentity as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  words: { flexShrink: 1, minWidth: 0 },
  chevron: { flexShrink: 0, opacity: CHEVRON_OPACITY },
  turned: { transform: [{ rotate: '180deg' }] },
  dot: { width: DOT_PX, height: DOT_PX, borderRadius: DOT_PX / 2, flexShrink: 0 },
  block: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  column: { flex: 1, minWidth: 0 },
  bone: { maxWidth: '100%' },
});
