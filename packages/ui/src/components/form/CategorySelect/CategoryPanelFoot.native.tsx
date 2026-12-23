import * as React from 'react';
import { Text, View } from 'react-native';

import {
  footerButtonReach,
  footerButtonStyle,
  footerEndStyle,
  footerHintStyle,
  footerStyle,
} from './CategorySelect.look.native';
import type { CategorySelectCopy } from '../../../copy';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../Button/Button.native';

interface FooterButtonProps {
  label: string;
  main?: boolean;
  sheet: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
}

function FooterButton({ label, main = false, sheet, testID, ...rest }: FooterButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Button
      {...rest}
      variant={main ? 'solid' : 'outline'}
      size="xs"
      data-testid={testID}
      hitSlop={footerButtonReach(theme, sheet)}
      style={footerButtonStyle(theme, sheet)}
    >
      {label}
    </Button>
  );
}

interface FootProps {
  sheet: boolean;
  /** The part of the sheet's foot the system draws over. */
  safeBottom: number;
  dataTestId: string;
  copy: CategorySelectCopy;
}

interface FooterProps extends Pick<FootProps, 'safeBottom' | 'dataTestId'> {
  hint: string;
  children: React.ReactNode;
}

function Footer({ hint, safeBottom, dataTestId, children }: FooterProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={`${dataTestId}-footer`} style={footerStyle(theme, safeBottom)}>
      <Text style={footerHintStyle(theme)}>{hint}</Text>
      <View style={footerEndStyle(theme)}>{children}</View>
    </View>
  );
}

interface MultiFootProps extends FootProps {
  count: number;
  changed: boolean;
  onClear: () => void;
  onApply: () => void;
}

/** Multi-select: the running count, Clear, and the button that publishes the draft. */
export function CategoryMultiFoot(props: MultiFootProps): React.JSX.Element {
  const { count, changed, onClear, onApply, sheet, safeBottom, dataTestId, copy } = props;
  return (
    <Footer hint={copy.footer.selectedCount(count)} safeBottom={safeBottom} dataTestId={dataTestId}>
      <FooterButton
        label={copy.footer.clear}
        sheet={sheet}
        disabled={count === 0}
        onPress={onClear}
        testID={`${dataTestId}-clear`}
      />
      <FooterButton
        main
        label={changed ? copy.footer.apply : copy.footer.close}
        sheet={sheet}
        onPress={onApply}
        testID={`${dataTestId}-apply`}
      />
    </Footer>
  );
}

/** Single-select: a hint and a way out. Picking a row commits directly. */
export function CategorySingleFoot(props: FootProps & { onCancel: () => void }): React.JSX.Element {
  const { onCancel, sheet, safeBottom, dataTestId, copy } = props;
  return (
    <Footer hint={copy.footer.singleHint} safeBottom={safeBottom} dataTestId={dataTestId}>
      <FooterButton label={copy.footer.cancel} sheet={sheet} onPress={onCancel} testID={`${dataTestId}-cancel`} />
    </Footer>
  );
}
