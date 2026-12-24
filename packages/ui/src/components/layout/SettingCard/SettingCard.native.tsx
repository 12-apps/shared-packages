import * as React from 'react';
import { Text as RNText, View } from 'react-native';

import { OpenBody } from './SettingCard.body.native';
import { useFocusHandoff } from './SettingCard.focus.native';
import { SettingIcon } from './SettingCard.icon.native';
import { MID_ROW, bodyTextLook, headerLook, openLook, surfaceLook, titleBoxLook, titleLook, titleRowLook } from './SettingCard.look.native';
import { partTestId } from './SettingCard.part-id';
import { useSettingCardState } from './SettingCard.state';
import { SummaryText, useSummaryInfo } from './SettingCard.summary.native';
import type { SettingCardProps, SettingHeadingLevel } from './SettingCard.types.native';
import { SettingCellContext, useGridPlace } from './SettingGrid.context.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria, type WebAria } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Chip } from '../../data-display/Chip/Chip.native';
import { Button } from '../../form/Button/Button.native';

const levelOf = (heading: SettingHeadingLevel): WebAria['aria-level'] => Number(heading.slice(1)) as WebAria['aria-level'];

interface HeaderProps {
  props: SettingCardProps;
  titleId: string;
  titleRef: React.Ref<RNText>;
  testId: string | undefined;
  /** The [i] while the summary is cut. */
  info: React.ReactNode;
  edit: React.ReactNode;
}

/** Icon, title, the host's action, status pill and [i], and Edit at the row's far end while the card is closed. */
function CardHeader({ props, titleId, titleRef, testId, info, edit }: HeaderProps): React.JSX.Element {
  const { title, headingLevel = 'h3', icon, titleAction, status } = props;
  const theme = useUiTheme();
  return (
    <View style={headerLook}>
      <SettingIcon icon={icon} />
      <View style={titleRowLook(theme)}>
        <RNText
          ref={titleRef}
          id={titleId}
          role="heading"
          {...webAria({ 'aria-level': levelOf(headingLevel) })}
          testID={partTestId(testId, 'title')}
          style={[titleLook(theme), titleBoxLook]}
        >
          {title}
        </RNText>
        {renderTextChildren(titleAction, bodyTextLook(theme))}
        {status ? (
          <Chip
            label={status.label}
            color={status.color ?? 'neutral'}
            size="sm"
            variant="outlined"
            style={MID_ROW}
            testID={partTestId(testId, 'status')}
          />
        ) : null}
        {info}
      </View>
      {edit}
    </View>
  );
}

/**
 * The native `SettingCard`: a setting, summarised while closed and edited in
 * place. The web's contract is on `SettingCard.tsx`, and the save, its outcome
 * and Cancel are the same code (`SettingCard.state.ts`).
 */
export const SettingCard = React.forwardRef<View, SettingCardProps>(function SettingCard(props, ref) {
  const { title, summary, copy, learnMore, children, closedPreview, titleAction, style } = props;
  const theme = usePageTheme();
  const base = React.useId();
  const titleId = `${base}-title`;
  const card = useSettingCardState(props);
  const { open, disabled } = card;
  const { bodyRef, titleRef, editRef } = useFocusHandoff(open);
  const place = useGridPlace(ref, { open });
  const testId = resolveTestId(props);
  const { text, info } = useSummaryInfo({ summary, titleAction, show: !open, label: copy.moreInfo ?? title, testId });

  const edit = open ? null : (
    <Button
      ref={editRef}
      variant="outline"
      color="neutral"
      size="sm"
      icon={<Icon name="Edit" size="xs" color={disabled ? theme.palette.action.disabled : theme.palette.text.primary} />}
      iconPosition="left"
      disabled={disabled}
      // Its own words AND the title, so a grid of cards is not a list of "Edit, Edit, Edit".
      aria-label={`${copy.edit} ${title}`}
      onPress={card.openCard}
      style={MID_ROW}
      testID={partTestId(testId, 'edit')}
    >
      {copy.edit}
    </Button>
  );

  return (
    <OnPageTheme>
      <SettingCellContext.Provider value={place.inside}>
        <View
          ref={place.ref}
          role="region"
          aria-labelledby={titleId}
          aria-busy={card.saving || undefined}
          {...webData({ state: open ? 'open' : 'closed' })}
          testID={testId}
          style={[surfaceLook(theme), open ? openLook(theme) : null, place.look, style]}
        >
          <CardHeader props={props} titleId={titleId} titleRef={titleRef} testId={testId} info={info} edit={edit} />
          {open ? (
            <OpenBody bodyRef={bodyRef} titleId={titleId} errorId={`${base}-error`} copy={copy} learnMore={learnMore} card={card} testId={testId}>
              {children}
            </OpenBody>
          ) : (
            <>
              {summary == null ? null : <SummaryText {...text} />}
              {renderTextChildren(closedPreview, bodyTextLook(theme))}
            </>
          )}
        </View>
      </SettingCellContext.Provider>
    </OnPageTheme>
  );
});

SettingCard.displayName = 'SettingCard';
(SettingCard as InlineLevel).inlineLevel = false;
