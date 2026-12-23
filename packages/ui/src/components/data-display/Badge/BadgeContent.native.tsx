import * as React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { BadgeSize, BadgeVariant } from './Badge.base';
import { badgeMetrics, badgeTextStyle } from './Badge.look.native';
import { BADGE_CONTENT_GAP } from './Badge.metrics';
import { textOnFill } from '../../typography/Text/Text.on-fill.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { renderTextChildren } from '../../../platform/text-children';
import { OnFill } from '../../../provider/OnFill.native';
import { useHeldTheme } from '../../../provider/PageTheme.native';
import type { ColorValue } from '../../../tokens/vocabulary';

/** The variants that paint the palette's fill; the others let the page or the paper through. */
const ON_FILL = new Set<BadgeVariant>(['default', 'count', 'gradient', 'destructive', 'success', 'warning']);

export interface BadgeContentProps {
  variant: BadgeVariant;
  size: BadgeSize;
  color: ColorValue;
  icon?: React.ReactNode;
  closable: boolean;
  content: React.ReactNode;
  idFor: (suffix: string) => string;
  onClose: () => void;
  closeLabel?: string;
}

/** The icon in the ink of the fill it lies on; on a badge with no fill it keeps its own. */
const iconOn = (variant: BadgeVariant, ink: string, icon: React.ReactNode): React.ReactNode =>
  ON_FILL.has(variant) ? <OnFill ink={ink}>{icon}</OnFill> : icon;

/** The same for a Text in the content. */
const textOn = (variant: BadgeVariant, ink: string): ReturnType<typeof textOnFill> | undefined =>
  ON_FILL.has(variant) ? textOnFill(ink) : undefined;

/**
 * The badge's inner run: optional icon, the content itself, optional close
 * button — the same three slots and the same ids `BadgeContent.tsx` builds. A
 * dot badge shows none of it.
 */
export function BadgeContent({
  variant,
  size,
  color,
  icon,
  closable,
  content,
  idFor,
  onClose,
  closeLabel = EN_US_UI_LABELS.common.close,
}: BadgeContentProps): React.JSX.Element | null {
  const theme = useHeldTheme();
  if (variant === 'dot') return null;

  const metrics = badgeMetrics(size);
  const text = badgeTextStyle(theme, variant, size, color);
  const hasContent = content !== null && content !== undefined;
  if (!icon && !hasContent && !closable) return null;

  return (
    <View style={styles.run}>
      {icon ? (
        <View testID={idFor('icon')} style={{ height: metrics.iconSize, justifyContent: 'center' }}>
          {iconOn(variant, text.color as string, icon)}
        </View>
      ) : null}
      {hasContent ? (
        <View testID={idFor('content')} style={styles.centre}>
          {renderTextChildren(content, text, 1, undefined, textOn(variant, text.color as string))}
        </View>
      ) : null}
      {closable ? (
        <Pressable
          testID={idFor('close')}
          role="button"
          aria-label={closeLabel}
          onPress={onClose}
          style={styles.close}
        >
          <Icon name="Close" size={metrics.closeIconSize} color={text.color as string} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  run: { flexDirection: 'row', alignItems: 'center', gap: BADGE_CONTENT_GAP },
  centre: { alignItems: 'center', justifyContent: 'center' },
  /** MUI's close `IconButton` sits half a spacing unit clear of the label. */
  close: { marginLeft: 4, alignItems: 'center', justifyContent: 'center' },
});
