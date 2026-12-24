import * as React from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { OwnPart, usePaperClick } from './Command.click.native';
import {
  childrenStyle,
  CommandInkContext,
  contentStyle,
  hairlineStyle,
  inksFor,
  paperStyle,
  pulseColor,
} from './Command.look.native';
import { COMMAND_MAX_HEIGHT, COMMAND_PULSE } from './Command.metrics';
import { CommandEmpty, CommandField, CommandList, CommandLoading } from './Command.parts.native';
import { resolveCommandProps, useCommandState } from './Command.state';
import type { CommandProps } from './Command.types.native';
import { useFocusOnShow } from '../../../platform/focus-on-show.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { dialogBackdrop, dialogKeyboardLift, dialogLook } from '../../feedback/Dialog/Dialog.look.native';

export {
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
  CommandLoading,
  CommandSeparator,
} from './Command.parts.native';

/** The scrolling area's height in dp, of a caller's dp or share of the window. */
function useMaxHeight(maxHeight: CommandProps['maxHeight'] = COMMAND_MAX_HEIGHT): number {
  const { height } = useWindowDimensions();
  return typeof maxHeight === 'number' ? maxHeight : (height * parseFloat(maxHeight)) / 100;
}

/**
 * The native `Command`: a search field over a list of commands, in the layer a
 * `Dialog` stands on, by the web's rules (`Command.state`).
 *
 * The hardware back button and a press on the backdrop close it. The paper
 * keeps clear of the soft keyboard, and what is left of it scrolls; a row runs
 * at the first tap, with the keyboard up.
 */
export function Command(props: CommandProps): React.JSX.Element {
  const theme = useUiTheme();
  const resolved = resolveCommandProps(props);
  const { open, variant, size, color, glow, pulse, items: _items, ...rest } = resolved;
  const surface = { variant, size, color, glow };
  const inks = inksFor(theme, surface);
  const state = useCommandState(resolved);
  const focus = useFocusOnShow(open, rest.autoFocus);
  const click = usePaperClick(rest.onClick);
  const maxHeight = useMaxHeight(rest.maxHeight);
  const reducedMotion = useReducedMotion();
  const testId = resolveTestId(props);
  const childId = (suffix: string): string | undefined => (testId ? `${testId}-${suffix}` : undefined);

  const list = (): React.JSX.Element => {
    if (rest.loading) return <CommandLoading dataTestId={childId('loading')} />;
    if (state.filteredItems.length === 0) return <CommandEmpty message={rest.emptyMessage} dataTestId={childId('empty')} />;
    return (
      <CommandList
        items={state.filteredItems}
        onSelect={state.handleSelect}
        showCategories={rest.showCategories}
        showShortcuts={rest.showShortcuts}
        showDescriptions={rest.showDescriptions}
        dataTestId={childId('list')}
      />
    );
  };

  return (
    <ModalLayer
      open={open}
      onShow={focus.onShow}
      onRequestDismiss={() => rest.onOpenChange?.(false)}
      backdrop={{ testID: childId('backdrop'), style: dialogBackdrop(false) }}
      layerStyle={dialogLook(theme, { variant: 'default', size: 'md', borderRadius: 'md', glass: false, glow, pulse }).overlay}
      liftStyle={(overlap) => dialogKeyboardLift(theme, 'default', overlap)}
    >
      <CommandInkContext.Provider value={inks}>
        <View testID={testId} {...click} style={[paperStyle(theme, surface), rest.style]}>
          {pulse && !reducedMotion ? (
            <PulseRing
              testID={`${testId ?? 'command'}-pulse`}
              color={pulseColor(theme, surface)}
              radius={theme.radius.md}
              spread={COMMAND_PULSE.spread}
              durationMs={COMMAND_PULSE.durationMs}
              fadeAt={COMMAND_PULSE.fadeAt}
              opacity={COMMAND_PULSE.alpha}
            />
          ) : null}
          <View style={contentStyle(theme, surface)}>
            <OwnPart.Provider value>
              <CommandField
                fieldRef={focus.fieldRef}
                autoFocus={focus.autoFocus}
                value={state.internalValue}
                onChange={state.handleValueChange}
                onFocus={rest.onFocus}
                onBlur={rest.onBlur}
                disabled={rest.disabled}
                placeholder={rest.placeholder}
                clearLabel={rest.clearLabel}
                dataTestId={childId('input')}
              />
            </OwnPart.Provider>
            <View style={hairlineStyle(inks)} />
            <ScrollView keyboardShouldPersistTaps="handled" style={[styles.scroll, { maxHeight }]}>
              <OwnPart.Provider value>{list()}</OwnPart.Provider>
              {renderTextChildren(rest.children, childrenStyle(theme, inks, size))}
            </ScrollView>
          </View>
        </View>
      </CommandInkContext.Provider>
    </ModalLayer>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
});

Command.displayName = 'Command';
(Command as InlineLevel).inlineLevel = true;
