/**
 * The switcher's trigger: the current place's name and a chevron, its name
 * cut with an ellipsis past a width so a long name never pushes the bar's
 * other controls; on a phone, the place's icon and the chevron only. Either
 * way the whole name is its accessible name and its tooltip. A host may draw
 * a suffix after the name that stays whole while only the name is cut, and
 * name the place for its tooltip and accessible name apart from what it shows.
 */
import { Tooltip } from '@12-apps/ui/data-display/Tooltip';
import { Button } from '@12-apps/ui/form/Button';
import { Icon, type IconName } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import { useState, type JSX, type RefObject } from 'react';

/** How the trigger shows the place: `auto` is the name, or the icon below 640 px. */
export type TenantSwitcherTriggerShape = 'auto' | 'named' | 'icon';

/** Below this width an `auto` trigger is the place's icon and the chevron (the phone's bar). */
const PHONE_PX = 640;
/** The name's widest, in design px: past it the name ends in an ellipsis. */
const NAME_MAX_WIDTH = 220;
/** The icon of a phone's trigger when the host gives none. */
const DEFAULT_ICON: IconName = 'Home';

/**
 * The suffix as drawn: its spaces at either end kept (no-break), since a
 * flex item drops a plain space at its edge.
 */
function keptSpaces(suffix: string): string {
  return suffix.replace(/^ +| +$/gu, (spaces) => '\u00A0'.repeat(spaces.length));
}

interface SwitcherTriggerProps {
  readonly name: string;
  /** Drawn after the name, never cut: only the name gives way. */
  readonly nameSuffix: string | undefined;
  /** The whole place, as the tooltip reads it. */
  readonly tooltip: string;
  readonly label: string;
  readonly shape: TenantSwitcherTriggerShape;
  readonly icon: IconName | undefined;
  readonly open: boolean;
  readonly anchor: RefObject<HTMLButtonElement | null>;
  readonly onToggle: () => void;
}

/** The name, cut with an ellipsis; with a suffix, the suffix after it stays whole. */
function TriggerName({ name, nameSuffix }: { readonly name: string; readonly nameSuffix: string | undefined }): JSX.Element {
  const text = (
    <Text truncate dataTestId="switcher-trigger-name">
      {name}
    </Text>
  );
  if (!nameSuffix) return text;
  return (
    <Box direction="row" align="center" minWidth={0}>
      {text}
      <Box shrink={0}>
        <Text noWrap dataTestId="switcher-trigger-suffix">
          {keptSpaces(nameSuffix)}
        </Text>
      </Box>
    </Box>
  );
}

/** The button that opens the switcher, named `label`, its tooltip `tooltip`. */
export function SwitcherTrigger({ name, nameSuffix, tooltip, label, shape, icon, open, anchor, onToggle }: SwitcherTriggerProps): JSX.Element {
  const phone = useCompact(PHONE_PX);
  const iconOnly = shape === 'icon' || (shape === 'auto' && phone);
  // Held here so it closes as the switcher opens: the hover or focus that opened it would leave it over the panel.
  const [hint, setHint] = useState(false);
  return (
    <Tooltip title={tooltip} open={hint && !open} onOpen={() => setHint(true)} onClose={() => setHint(false)}>
      <Button
        ref={anchor}
        variant="ghost"
        color="neutral"
        icon={<Icon name="KeyboardArrowDown" />}
        iconPosition="right"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setHint(false);
          onToggle();
        }}
        dataTestId="switcher-trigger"
      >
        {iconOnly ? (
          <Icon name={icon ?? DEFAULT_ICON} dataTestId="switcher-trigger-mark" />
        ) : (
          <Box direction="row" align="center" gap={0.75} maxWidth={NAME_MAX_WIDTH} minWidth={0}>
            {icon ? <Icon name={icon} dataTestId="switcher-trigger-glyph" /> : null}
            <TriggerName name={name} nameSuffix={nameSuffix} />
          </Box>
        )}
      </Button>
    </Tooltip>
  );
}
