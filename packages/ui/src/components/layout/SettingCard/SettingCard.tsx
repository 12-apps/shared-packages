import Box from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React, { forwardRef, useId } from 'react';

import { Icon } from '../../../icons';
import { OnPageTheme } from '../../../provider/PageTheme';
import { Button } from '../../form/Button';
import { heldButtonStyle } from '../../form/Button/Button.held';
import { FormHoldScope, useFormHoldRoot } from '../../form/FormHold/FormHold';

import { useSettingCard } from './SettingCard.hooks';
import { SETTING_SPACE } from './SettingCard.metrics';
import { LearnMore, PendingSpinner, SaveError, SettingHeader, partTestId } from './SettingCard.parts';
import { SETTING_CARD_OPEN_ATTR, actionsStyles, surfaceStyles, withCallerSx } from './SettingCard.styles';
import { useSummaryInfo } from './SettingCard.summary';
import type { SettingCardCopy, SettingCardProps } from './SettingCard.types';

interface OpenBodyProps {
  bodyRef: React.RefObject<HTMLDivElement | null>;
  titleId: string;
  errorId: string;
  copy: SettingCardCopy;
  learnMore?: React.ReactNode;
  children: React.ReactNode;
  saving: boolean;
  error: string | null;
  saveDisabled: boolean;
  onSave: () => void;
  onCancel: () => void;
  dataTestId?: string;
}

/**
 * The open card: the host's form, the disclosure, the failure line, and the
 * two actions.
 *
 * Save is NOT `disabled` while it saves — it is `aria-disabled` and ignores
 * the click. A disabled button drops the focus it holds, so a keyboard user
 * who pressed Save would land on `<body>` and, if the save then failed, have
 * to find their way back to the form from the top of the page.
 *
 * It is also a form HOLD scope (`useFormHold`): while the host's form holds it
 * — a photo still uploading — Save is `aria-disabled` and a press does nothing,
 * WITHOUT the saving spinner: the upload shows its own progress where the photo
 * is, and an upload must not look like a save. Cancel stays live, so the host's
 * `onCancel` can abort the upload; only the card's own save disables it.
 */
const OpenBody: React.FC<OpenBodyProps> = ({
  bodyRef, titleId, errorId, copy, learnMore, children, saving, error, saveDisabled, onSave, onCancel, dataTestId,
}) => {
  const theme = useTheme();
  // Isolated: a card is its own form. Another card's upload never holds this
  // one's Save, and this one's never holds a provider the page put around it.
  const hold = useFormHoldRoot({ isolate: true });
  const { busy } = hold;
  // Looks as unavailable as it is (the theme's disabled tokens, label still
  // readable at 3:1), without the spinner a save would show.
  const heldStyle = busy ? heldButtonStyle(theme) : undefined;
  const pressSave = () => {
    if (!busy) onSave();
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onCancel();
  };

  return (
    <Box
      ref={bodyRef}
      role="group"
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      sx={{ display: 'flex', flexDirection: 'column', gap: SETTING_SPACE.bodyGap, flex: 1 }}
      data-testid={partTestId(dataTestId, 'body')}
    >
      <FormHoldScope value={hold}>
        <Box>{children}</Box>
      </FormHoldScope>
      {learnMore && (
        <LearnMore label={copy.learnMore} dataTestId={dataTestId}>
          {learnMore}
        </LearnMore>
      )}
      <SaveError id={errorId} message={error} dataTestId={dataTestId} />
      <Box sx={(theme) => actionsStyles(theme)}>
        <Button variant="ghost" color="neutral" onClick={onCancel} disabled={saving} dataTestId={partTestId(dataTestId, 'cancel')}>
          {copy.cancel}
        </Button>
        <Button
          variant="solid"
          onClick={pressSave}
          disabled={saveDisabled}
          aria-disabled={saving || busy || undefined}
          style={heldStyle}
          aria-describedby={error ? errorId : undefined}
          icon={saving ? <PendingSpinner dataTestId={dataTestId} /> : undefined}
          iconPosition="left"
          dataTestId={partTestId(dataTestId, 'save')}
        >
          {saving ? copy.saving : copy.save}
        </Button>
      </Box>
    </Box>
  );
};

/**
 * A setting, summarised while closed and edited in place.
 *
 * Closed: title, status pill, a summary of at most two lines (an [i] beside the
 * title holds the rest) and Edit. Edit opens the card
 * where it is — no dialog, no route — around the host's form, a "learn more"
 * disclosure and Cancel / Save. Save may be async: the card holds its saving
 * state while the promise is pending, closes when it resolves, and stays open
 * with the error when it rejects. Focus moves into the card as it opens and
 * back to Edit as it closes.
 */
interface EditTriggerProps {
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  id: string;
  titleId: string;
  label: string;
  disabled: boolean;
  onOpen: () => void;
  dataTestId?: string;
}

/** Edit. Its accessible name is "Edit" AND the card's title, so a grid of them is not a list of "Edit, Edit, Edit". */
const EditTrigger: React.FC<EditTriggerProps> = ({ triggerRef, id, titleId, label, disabled, onOpen, dataTestId }) => (
  <Button
    ref={triggerRef}
    id={id}
    variant="outline"
    color="neutral"
    size="sm"
    icon={<Icon name="Edit" size="xs" />}
    iconPosition="left"
    disabled={disabled}
    aria-labelledby={`${id} ${titleId}`}
    onClick={onOpen}
    dataTestId={partTestId(dataTestId, 'edit')}
  >
    {label}
  </Button>
);

/**
 * A setting, summarised while closed and edited in place.
 *
 * Closed: title, status pill, a one-line summary and Edit. Edit opens the card
 * where it is — no dialog, no route — around the host's form, a "learn more"
 * disclosure and Cancel / Save. Save may be async: the card holds its saving
 * state while the promise is pending, closes when it resolves, and stays open
 * with the error when it rejects. Focus moves into the card as it opens and
 * back to Edit as it closes.
 */
export const SettingCard = forwardRef<HTMLElement, SettingCardProps>(function SettingCard(props, ref) {
  const { title, headingLevel = 'h3', icon, status, summary, children, learnMore, copy, dataTestId, className, sx } = props;
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const card = useSettingCard(props);
  const { open } = card;
  const clamp = useSummaryInfo({ summary, titleAction: props.titleAction, show: !open, label: copy.moreInfo ?? title, dataTestId });

  return (
    <OnPageTheme>
      <Box
        component="section"
        ref={ref}
        aria-labelledby={titleId}
        aria-busy={card.saving || undefined}
        data-state={open ? 'open' : 'closed'}
        {...{ [SETTING_CARD_OPEN_ATTR]: open ? '' : undefined }}
        data-testid={dataTestId}
        className={className}
        sx={withCallerSx((theme) => surfaceStyles(theme, open), sx)}
      >
        <SettingHeader
          titleId={titleId}
          title={title}
          headingLevel={headingLevel}
          icon={icon}
          titleAction={props.titleAction}
          status={status}
          info={clamp.info}
          trailing={
            open ? null : (
              <EditTrigger
                triggerRef={card.editRef}
                id={`${baseId}-edit`}
                titleId={titleId}
                label={copy.edit}
                disabled={card.disabled}
                onOpen={card.openCard}
                dataTestId={dataTestId}
              />
            )
          }
          dataTestId={dataTestId}
        />
        {open ? (
          <OpenBody
            bodyRef={card.bodyRef}
            titleId={titleId}
            errorId={`${baseId}-error`}
            copy={copy}
            learnMore={learnMore}
            saving={card.saving}
            error={card.error}
            saveDisabled={card.saveDisabled}
            onSave={card.save}
            onCancel={card.cancel}
            dataTestId={dataTestId}
          >
            {children}
          </OpenBody>
        ) : (
          <>
            {summary != null && (
              <Box ref={clamp.ref} sx={clamp.sx} data-testid={partTestId(dataTestId, 'summary')}>
                {summary}
              </Box>
            )}
            {props.closedPreview}
          </>
        )}
      </Box>
    </OnPageTheme>
  );
});

SettingCard.displayName = 'SettingCard';
