import * as React from 'react';
import { ScrollView, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { panelPart, type PanelAction, type PanelSubmit } from './Panel.base';
import { PANEL_METRICS } from './Panel.metrics';
import type { PanelProps } from './Panel.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { Text } from '../../typography/Text/Text.native';

/**
 * A slot as React Native can render it: React Native refuses text outside a
 * `Text`, so each run of bare strings and numbers, a fragment's included, is
 * drawn as one `Text`; every other node passes through.
 */
function inText(node: React.ReactNode): React.ReactNode {
  const out: React.ReactNode[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length > 0) out.push(<Text>{run.join('')}</Text>);
    run = [];
  };
  const walk = (children: React.ReactNode) =>
    React.Children.forEach(children, (child) => {
      if (typeof child === 'string' || typeof child === 'number') run.push(String(child));
      else if (React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment) walk(child.props.children);
      else {
        flush();
        out.push(child);
      }
    });
  walk(node);
  flush();
  return out.map((child, index) => (React.isValidElement(child) ? React.cloneElement(child, { key: child.key ?? index }) : child));
}

interface FooterProps {
  actions: readonly PanelAction[];
  submit?: PanelSubmit;
  onSubmit?: () => void;
  narrow: boolean;
  theme: UiTheme;
  dataTestId?: string;
}

function footerStyle(theme: UiTheme, narrow: boolean): ViewStyle {
  return {
    flexDirection: narrow ? 'column-reverse' : 'row',
    justifyContent: 'flex-end',
    alignItems: narrow ? 'stretch' : 'center',
    gap: theme.spacing(1.5),
    paddingHorizontal: theme.spacing(3),
    paddingVertical: theme.spacing(2),
    borderTopWidth: 1,
    borderTopColor: theme.palette.divider,
    backgroundColor: theme.palette.background.default,
  };
}

/** The footer band: the other actions, then the submit; stacked full width, submit on top, when narrow. */
function PanelFooter({ actions, submit, onSubmit, narrow, theme, dataTestId }: FooterProps) {
  // The frame's 48px buttons, full width in the narrow frame.
  const button: ViewStyle = { minHeight: 48, paddingHorizontal: theme.spacing(2.5), alignSelf: narrow ? 'stretch' : 'auto' };
  return (
    <View testID={panelPart(dataTestId, 'footer')} style={footerStyle(theme, narrow)}>
      {actions.map((action, index) => (
        <Button
          key={index}
          variant={action.variant ?? 'outline'}
          color={action.color ?? 'neutral'}
          disabled={action.disabled}
          onClick={action.onClick}
          style={button}
          dataTestId={action.dataTestId ?? panelPart(dataTestId, `action-${index}`)}
        >
          {action.label}
        </Button>
      ))}
      {submit ? (
        <Button
          variant="solid"
          color="primary"
          disabled={submit.disabled || onSubmit === undefined}
          loading={submit.loading}
          onClick={onSubmit}
          style={button}
          dataTestId={submit.dataTestId ?? panelPart(dataTestId, 'submit')}
        >
          {submit.label}
        </Button>
      ) : null}
    </View>
  );
}

function frameStyle(theme: UiTheme, maxWidth: number): ViewStyle {
  return {
    width: '100%',
    maxWidth,
    maxHeight: '100%',
    flexShrink: 1,
    backgroundColor: theme.palette.background.paper,
    borderWidth: 1,
    borderColor: theme.palette.divider,
    borderRadius: 3 * theme.radius.md,
    overflow: 'hidden',
  };
}

/**
 * The native `Panel`: the web's frame on react-native views. The narrow frame
 * is read from the panel's own laid-out width (`onLayout`), the native
 * stand-in for the web's container query; the submit runs `onSubmit` on press.
 */
export const Panel = React.forwardRef<View, PanelProps>(function Panel(
  { title, hint, children, aside, actions = [], submit, onSubmit, maxWidth = PANEL_METRICS.maxWidth, narrowBelow = PANEL_METRICS.narrowBelow, dataTestId, style },
  ref,
) {
  const theme = useUiTheme();
  const [width, setWidth] = React.useState<number | null>(null);
  const narrow = width !== null && width < narrowBelow;
  const gutter = theme.spacing(3);
  const titleId = React.useId();

  return (
    <View ref={ref} testID={dataTestId} aria-labelledby={titleId} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} style={[frameStyle(theme, maxWidth), style]}>
      <View style={{ paddingHorizontal: gutter, paddingTop: gutter, paddingBottom: theme.spacing(2), gap: theme.spacing(0.75) }}>
        <View nativeID={titleId}>{inText(title)}</View>
        {hint ? (
          <View testID={panelPart(dataTestId, 'hint')} style={narrow ? { display: 'none' } : undefined}>
            {inText(hint)}
          </View>
        ) : null}
      </View>
      <ScrollView testID={panelPart(dataTestId, 'body')} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: theme.spacing(2) }}>
        {inText(children)}
      </ScrollView>
      {aside ? (
        <View testID={panelPart(dataTestId, 'aside')} style={{ paddingHorizontal: gutter, paddingBottom: theme.spacing(2) }}>
          {inText(aside)}
        </View>
      ) : null}
      {actions.length > 0 || submit ? (
        <PanelFooter actions={actions} submit={submit} onSubmit={onSubmit} narrow={narrow} theme={theme} dataTestId={dataTestId} />
      ) : null}
    </View>
  );
});

Panel.displayName = 'Panel';
