import * as React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { SCREEN_EDGES } from './Screen.base';
import type { ScreenProps } from './Screen.types.native';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps } from '../Box/box-layout';
import { paintedRole, paintsPaper } from '../Box/box-paper';
import { RefreshScopeProvider, useScrollerRefresh } from '../../../platform/refresh-scope.native';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';

const styles = StyleSheet.create({ fill: { flex: 1 }, content: { flexGrow: 1 } });

function keyboardBehavior(enabled: boolean): 'padding' | 'height' | undefined {
  if (!enabled) return undefined;
  return Platform.OS === 'ios' ? 'padding' : 'height';
}

/**
 * Drag-to-dismiss on a device only. react-native-web runs `dismissKeyboard()`
 * on EVERY scroll event of an `on-drag` ScrollView, including the one the
 * browser fires to bring a just-focused field into view, so on the web the
 * field the user tapped lost focus as soon as the viewport moved.
 */
function keyboardDismissMode(): 'on-drag' | 'none' {
  return Platform.OS === 'web' ? 'none' : 'on-drag';
}

/** Reuse a navigator's context, or own one outside the scrolling view. */
function ScreenBoundary({ children }: { children: React.ReactNode }): React.JSX.Element {
  const insets = React.useContext(SafeAreaInsetsContext);
  return insets === null
    ? <SafeAreaProvider style={styles.fill}>{children}</SafeAreaProvider>
    : <>{children}</>;
}

/** What the caller's `scrollViewProps` say first, and `Screen` says otherwise. */
function viewportOwn(given: ScreenProps['scrollViewProps'], testID: string | undefined, refreshControl: ScrollViewProps['refreshControl']): ScrollViewProps {
  return {
    refreshControl: given?.refreshControl ?? refreshControl,
    testID: given?.testID ?? (testID ? `${testID}-viewport` : undefined),
  };
}

export const Screen = React.forwardRef<View, ScreenProps>(({
  children, scroll = true, safeAreaEdges = SCREEN_EDGES,
  keyboardAvoiding = true, keyboardVerticalOffset = 0, bg = 'default',
  style, contentContainerStyle, scrollViewProps, ...props
}, ref) => {
  const theme = useUiTheme();
  const { layout, rest } = splitBoxProps(props);
  const testID = resolveTestId(layout);
  const { refreshControl, inside } = useScrollerRefresh({ eligible: scroll });
  const contentStyle = [styles.content, nativeBoxLayout(resolveBoxLayout({ ...layout, direction: 'column' }, theme)), contentContainerStyle];
  return (
    <OnPageTheme paper={paintsPaper({ bg })} fill={paintedRole({ bg })}>
      <ScreenBoundary>
        <View ref={ref} testID={testID} {...rest} style={[styles.fill, nativeBoxLayout(resolveBoxLayout({ bg }, theme)), style]}>
          <SafeAreaView edges={safeAreaEdges} style={styles.fill}>
            <KeyboardAvoidingView style={styles.fill} enabled={keyboardAvoiding}
              behavior={keyboardBehavior(keyboardAvoiding)} keyboardVerticalOffset={keyboardVerticalOffset}>
              {scroll ? (
                <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={keyboardDismissMode()} {...scrollViewProps}
                  {...viewportOwn(scrollViewProps, testID, refreshControl)}
                  style={styles.fill} contentContainerStyle={contentStyle}
                  horizontal={false} automaticallyAdjustKeyboardInsets={false}
                  automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never">
                  <RefreshScopeProvider value={inside}>{children}</RefreshScopeProvider>
                </ScrollView>
              ) : <View style={[styles.fill, contentStyle]}>{children}</View>}
            </KeyboardAvoidingView>
          </SafeAreaView>
        </View>
      </ScreenBoundary>
    </OnPageTheme>
  );
});
Screen.displayName = 'Screen';
(Screen as InlineLevel).inlineLevel = false;
