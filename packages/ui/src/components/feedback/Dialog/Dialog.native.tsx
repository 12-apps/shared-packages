import * as React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { dialogShapeOf, hasSpacingSlot, withDialogDefaults } from './Dialog.helpers';
import {
  dialogBackdrop,
  dialogKeyboardLift,
  dialogLook,
  dialogSheetGrip,
  padsBottom,
  type DialogLook,
} from './Dialog.look.native';
import {
  DIALOG_BODY_PADDING_UNITS,
  DIALOG_PHONE_BELOW_PX,
  DIALOG_PULSE,
  DIALOG_SIDE_PANEL_FROM_PX,
} from './Dialog.metrics';
import type { DialogPlacement } from './Dialog.placement.native';
import type { DialogProps } from './Dialog.types.native';
import {
  DialogActions,
  DialogContent,
  DialogFooterHiddenContext,
  DialogHeader,
  DialogTitledContext,
  dialogBodyTextStyle,
} from './DialogParts.native';
import { Box } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { HUGGED_BODY, PaperHugsContext, hasOwnHeight } from '../../../platform/paper-hug.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';

// The shared stories import all four names from `./Dialog`, which resolves here
// under Metro and in the native Storybook; the slots live in their own file to
// keep this one about the envelope, and are re-exported so that import works.
export { DialogActions, DialogContent, DialogHeader } from './DialogParts.native';

/**
 * The dialog body. Consumers that pass raw children (no `DialogContent`) would
 * render them flush against the paper edges — give them comfortable default
 * padding; `DialogContent`/`DialogActions` users keep managing their own.
 *
 * The web can also catch a slot passed through a COMPONENT boundary, with a
 * `:has()` selector that asks the DOM one step after React could. React Native
 * has no such selector, so only the element-type check runs here — see
 * NATIVE-NOTES.md.
 */
const styles = StyleSheet.create({
  /** Same sizing `DialogParts`' content slot uses, so a raw body behaves like one. */
  rawBody: { flexGrow: 1, flexShrink: 1 },
});

function bodyOf(theme: UiTheme, children: React.ReactNode, { hasTitle, hug }: { hasTitle: boolean; hug: boolean }): React.ReactNode {
  if (hasSpacingSlot(children, [DialogContent, DialogActions])) return children;
  const top = hasTitle ? DIALOG_BODY_PADDING_UNITS.topUnderTitle : DIALOG_BODY_PADDING_UNITS.top;
  // A `ScrollView`, not a `View`: MUI's paper is `overflow-y: auto`, so
  // overlong raw children scroll on the web. The native paper is `maxHeight:
  // '100%'` with its overflow hidden, so a plain wrapper clipped them with no
  // way to reach the rest. `DialogContent` already gets this treatment; raw
  // children were the one path that did not.
  return (
    <FieldScrollView
      style={[styles.rawBody, hug ? HUGGED_BODY : null]}
      contentContainerStyle={{
        paddingHorizontal: theme.spacing(DIALOG_BODY_PADDING_UNITS.horizontal),
        paddingBottom: theme.spacing(DIALOG_BODY_PADDING_UNITS.bottom),
        paddingTop: theme.spacing(top),
      }}
    >
      {renderTextChildren(children, dialogBodyTextStyle(theme))}
    </FieldScrollView>
  );
}

/** Whether `DialogActions` is written anywhere among these elements. */
function writesActions(children: React.ReactNode): boolean {
  return React.Children.toArray(children).some(
    (child) =>
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      (child.type === DialogActions || writesActions(child.props.children)),
  );
}

/**
 * The elements known to draw a box. Any other may draw none, as a provider or a
 * component returning its children does, and what it holds folds as the footer.
 */
const BOXES: ReadonlySet<unknown> = new Set([View, ScrollView, Box, Stack, DialogHeader]);

/**
 * A child of a placed dialog, told whether it folds: a row of actions written
 * inside one of the caller's boxes is shown, as the web shows it. A box is
 * wrapped, folded or not, so that no child remounts when the answer changes.
 */
function keepingRow(child: React.ReactNode, folded: boolean): React.ReactNode {
  // The footer itself, and a content slot, which answers for what it holds.
  if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return child;
  if (child.type === React.Fragment) return <React.Fragment key={child.key}>{keepingRows(child.props.children, folded)}</React.Fragment>;
  if (!BOXES.has(child.type)) return child;
  return (
    <DialogFooterHiddenContext.Provider key={child.key} value={folded && !writesActions(child.props.children)}>
      {child}
    </DialogFooterHiddenContext.Provider>
  );
}

function keepingRows(children: React.ReactNode, folded: boolean): React.ReactNode {
  return React.Children.map(children, (child) => keepingRow(child, folded));
}

/**
 * A placement's columns: each direct child named by `data-dialog-column` gets
 * the style around it. The others stay as they are, and no padded body is added.
 */
function columnsOf(theme: UiTheme, children: React.ReactNode, columns: NonNullable<DialogLook['columns']>, folded: boolean): React.ReactNode {
  return React.Children.toArray(children).map((child) => {
    // Native draws a loose string only inside a `<Text>`.
    if (!React.isValidElement<{ 'data-dialog-column'?: keyof typeof columns; children?: React.ReactNode }>(child)) {
      return renderTextChildren(child, dialogBodyTextStyle(theme));
    }
    // Fragments are transparent, as they are to the web's DOM.
    if (child.type === React.Fragment) return <React.Fragment key={child.key}>{columnsOf(theme, child.props.children, columns, folded)}</React.Fragment>;
    const name = child.props['data-dialog-column'];
    if (!name) return keepingRow(child, folded);
    // A row of actions inside a column is that column's, not the dialog's footer.
    return (
      <View key={child.key} style={columns[name]}>
        <DialogFooterHiddenContext.Provider value={false}>{child}</DialogFooterHiddenContext.Provider>
      </View>
    );
  });
}

/** The body in its columns or its wrapper, with what the slots in it read from the paper. */
function bodyUnder(
  theme: UiTheme,
  children: React.ReactNode,
  { look, placement, hug, hasTitle }: { look: DialogLook; placement: DialogPlacement | undefined; hug: boolean; hasTitle: boolean },
): React.JSX.Element {
  const folded = Boolean(look.footerHidden);
  // Asked of the prop, not of the look: nothing the window or an option changes may remount a child.
  const kept = placement ? keepingRows(children, folded) : children;
  const body = look.columns ? columnsOf(theme, children, look.columns, folded) : bodyOf(theme, kept, { hasTitle, hug });
  return (
    <PaperHugsContext.Provider value={hug}>
      <DialogFooterHiddenContext.Provider value={folded}>{body}</DialogFooterHiddenContext.Provider>
    </PaperHugsContext.Provider>
  );
}

/**
 * Whether a `<DialogHeader>` arrived as a CHILD rather than through the `title`
 * prop.
 *
 * The web tightens a body under a title with
 * `.MuiDialogTitle-root + &.MuiDialogContent-root` — a CSS sibling selector, so
 * it fires however the title got there. Native reads a context instead, and the
 * context was set from the `title` prop alone, which is the composition nothing
 * uses: every story and `Dialog.md` write the header as a child, and those
 * bodies took the untitled 24px inset where the web gives them 12px.
 */
function hasHeaderChild(children: React.ReactNode): boolean {
  return React.Children.toArray(children).some(
    (child) => React.isValidElement(child) && child.type === DialogHeader,
  );
}

export function Dialog(rawProps: DialogProps): React.JSX.Element {
  const {
    children, open, variant, size, title, description, showCloseButton, closeLabel, backdrop: _backdrop,
    persistent, glass, gradient: _gradient, glow, pulse, borderRadius, onClose, placement, ...others
  } = withDialogDefaults(rawProps);

  const theme = useUiTheme();
  // `side-panel` reads the window here, inside the package, as the web reads
  // its media query: the panel from 900px, the edge-to-edge sheet below it.
  const viewport = useWindowDimensions();
  const shape = dialogShapeOf(variant, viewport.width >= DIALOG_SIDE_PANEL_FROM_PX);
  const phone = viewport.width < DIALOG_PHONE_BELOW_PX;
  // Null with no provider above, which is no inset.
  const insets = React.useContext(SafeAreaInsetsContext);
  const testID = resolveTestId(others, 'dialog');
  const { style, ...modalProps } = withoutTestIdProps(others);

  // A persistent dialog refuses both routes out that are not a button: the
  // backdrop and Escape (which `Modal` routes through `onRequestClose`).
  const dismiss = persistent ? undefined : onClose;

  const placed = shape === 'drawer' || shape === 'sheet' ? undefined : placement;
  // The keyboard's overlap already covers the home indicator: never both.
  const lookAt = (overlap: number) => {
    const safeBottom = padsBottom(style) ? undefined : Math.max(0, (insets?.bottom ?? 0) - overlap);
    const look = dialogLook(theme, { variant: shape, size, borderRadius, glass, glow, pulse, phone, safeBottom });
    return placed ? placed(theme, look, { width: viewport.width, height: viewport.height, insets, safeBottom }) : look;
  };
  const look = lookAt(0);
  const hug = !hasOwnHeight([look.paper, style]);

  return (
    <ModalLayer
      open={open}
      onRequestDismiss={dismiss}
      backdrop={{ testID: `${testID}-backdrop`, style: dialogBackdrop(glass) }}
      layerStyle={look.overlay}
      liftStyle={(overlap) => dialogKeyboardLift(theme, placed ? 'sheet' : shape, overlap, phone)}
      {...modalProps}
    >
      {(overlap) => {
        const { paper, columns } = lookAt(overlap);
        return (
          <View testID={testID} style={[paper, style]}>
            {shape === 'sheet' ? (
              <View aria-hidden testID={`${testID}-grip`} style={dialogSheetGrip(theme)} />
            ) : null}
            {pulse ? (
              <PulseRing
                color={theme.palette.primary.main}
                radius={look.radius}
                squareFoot={look.squareFoot}
                spread={DIALOG_PULSE.spread}
                durationMs={DIALOG_PULSE.durationMs}
                fadeAt={DIALOG_PULSE.fadeAt}
                opacity={DIALOG_PULSE.alpha}
                testID={`${testID}-pulse`}
              />
            ) : null}
            <DialogTitledContext.Provider value={Boolean(title) || hasHeaderChild(children)}>
              {title ? (
                <DialogHeader
                  title={title}
                  subtitle={description}
                  showCloseButton={showCloseButton}
                  closeLabel={closeLabel}
                  onClose={onClose}
                  dataTestId={testID}
                />
              ) : null}
              {bodyUnder(theme, children, { look: { ...look, columns }, placement, hug, hasTitle: Boolean(title) })}
            </DialogTitledContext.Provider>
          </View>
        );
      }}
    </ModalLayer>
  );
}

Dialog.displayName = 'Dialog';
(Dialog as InlineLevel).inlineLevel = true;
