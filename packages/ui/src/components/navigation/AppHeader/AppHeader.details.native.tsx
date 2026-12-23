import * as React from 'react';
import { StyleSheet, Text as RNText, View, useWindowDimensions } from 'react-native';

import { DETAILS_MAX_WIDTH, SMALLEST_PHONES_PX } from './AppHeader.metrics';
import type { AppHeaderDetailRow, AppHeaderDetailsAction, AppHeaderDetailsProps } from './AppHeader.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import { readableInk } from '../../data-display/HeatMap/heat-map-colors';
import { Sheet } from '../../data-display/Sheet/Sheet.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Button } from '../../form/Button/Button.native';

/** The tone's accent, or the shade of it that reads at 4.5:1 on the panel. */
function toneInk(theme: UiTheme, tone: ColorValue): string {
  const { main, light, dark } = theme.palette[tone];
  const shade = theme.palette.mode === 'dark' ? light : dark;
  return readableInk(theme, theme.palette.background.paper, [main, shade, theme.palette.text.primary]);
}

/**
 * One label/value line. Both sides wrap, and the label takes at most half: at
 * twice the text size a device has no page to scroll sideways to.
 */
function DetailRow({ row, last, testID }: { row: AppHeaderDetailRow; last: boolean; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  const body = muiTypeStyle(theme, 'body1');
  return (
    <View
      testID={testID}
      style={[
        styles.row,
        { gap: theme.spacing(2), paddingVertical: theme.spacing(1.5) },
        last ? null : { borderBottomWidth: 1, borderBottomColor: theme.palette.divider },
      ]}
    >
      <RNText style={[styles.label, { ...body, color: theme.palette.text.secondary }]}>{row.label}</RNText>
      <View style={styles.value}>
        {/* Each piece in a holder as wide as it is, up to this side, so a word with no space breaks there. */}
        {React.Children.map(
          renderTextChildren(row.value, {
            ...body,
            textAlign: 'right',
            fontWeight: row.tone ? '700' : '500',
            color: row.tone ? toneInk(theme, row.tone) : theme.palette.text.primary,
          }),
          (piece) => (
            <View style={styles.held}>{piece}</View>
          ),
        )}
      </View>
    </View>
  );
}

/** The rows plus whatever the caller put under them. */
function DetailsBody({
  rows = [],
  children,
  testID,
}: Pick<AppHeaderDetailsProps, 'rows' | 'children'> & { testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={`${testID}-body`}>
      {rows.map((row, index) => (
        <DetailRow
          key={row.id ?? row.label}
          row={row}
          last={index === rows.length - 1 && !children}
          testID={`${testID}-row`}
        />
      ))}
      {renderTextChildren(children, { ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary })}
    </View>
  );
}

function DetailsAction({ action, testID }: { action: AppHeaderDetailsAction; testID: string }): React.JSX.Element {
  return (
    <Button
      variant="solid"
      color={action.color ?? 'primary'}
      size="lg"
      fullWidth
      disabled={action.disabled}
      onClick={action.onClick}
      dataTestId={action.dataTestId ?? `${testID}-action`}
    >
      {action.label}
    </Button>
  );
}

interface SurfaceProps extends Pick<AppHeaderDetailsProps, 'open' | 'onClose' | 'title' | 'subtitle'> {
  footer: React.JSX.Element | null;
  dataTestId: string;
  children: React.ReactNode;
}

/** Words are the panel's own description; anything richer stands above the rows. */
function splitSubtitle(subtitle: React.ReactNode): { description?: string; rich: React.ReactNode } {
  const description = plainText(subtitle) || undefined;
  return { description, rich: description === undefined ? subtitle : null };
}

function DetailsSheet({ open, onClose, title, subtitle, footer, dataTestId, children }: SurfaceProps): React.JSX.Element {
  const { width } = useWindowDimensions();
  const { description, rich } = splitSubtitle(subtitle);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      position="bottom"
      // As tall as what it holds, up to the window; a preset would scroll six rows on a phone with room.
      style={{ maxHeight: width < SMALLEST_PHONES_PX ? '100%' : '90%' }}
      title={title}
      description={description}
      showCloseButton
      // The handle promises a drag that a panel of its content's height does not answer.
      showHandle={false}
      footer={footer}
      dataTestId={dataTestId}
    >
      {rich}
      {children}
    </Sheet>
  );
}

function DetailsDialog({ open, onClose, title, subtitle, footer, dataTestId, children }: SurfaceProps): React.JSX.Element {
  const theme = useUiTheme();
  const { description, rich } = splitSubtitle(subtitle);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      showCloseButton
      style={{ maxWidth: DETAILS_MAX_WIDTH, borderRadius: theme.radius.md * 3 }}
      dataTestId={dataTestId}
    >
      {rich}
      {children}
      {footer ? <View style={{ paddingTop: theme.spacing(2) }}>{footer}</View> : null}
    </Dialog>
  );
}

/**
 * The native panel behind the header's disclosure: the `Sheet` on a window
 * narrower than `breakpoint`, the `Dialog` from there, and either one always
 * when `presentation` names it. Hardware Back closes both.
 */
export function AppHeaderDetails({
  rows,
  children,
  action,
  presentation = 'auto',
  breakpoint = 'sm',
  dataTestId = 'app-header-details',
  open,
  onClose,
  title,
  subtitle,
}: AppHeaderDetailsProps): React.JSX.Element {
  const compact = useBreakpointDown(breakpoint);
  const Surface = presentation === 'sheet' || (presentation === 'auto' && compact) ? DetailsSheet : DetailsDialog;
  return (
    <Surface
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={action ? <DetailsAction action={action} testID={dataTestId} /> : null}
      dataTestId={dataTestId}
    >
      <DetailsBody rows={rows} testID={dataTestId}>
        {children}
      </DetailsBody>
    </Surface>
  );
}

AppHeaderDetails.displayName = 'AppHeaderDetails';
// A layer over the screen, open or closed: nothing in place, as `Sheet` and `Dialog`.
(AppHeaderDetails as InlineLevel).inlineLevel = true;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  label: { flexShrink: 0, maxWidth: '50%' },
  value: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  held: { maxWidth: '100%' },
});
