/**
 * The switcher's trigger: the current place's name and a chevron, its name
 * cut with an ellipsis past a width so a long name never pushes the bar's
 * other controls; on a phone, the place's icon and the chevron only. Either
 * way the whole name is its accessible name and its tooltip. A `named` trigger
 * on a phone is the name as a line of its own, under the host's brand
 * (FUT-3819): bare text, with no box, inline padding or glyph, the name a caption, so the whole
 * name shows where the bar has room for it (FUT-9279). A host may draw a
 * suffix after the name; the name keeps its room first and the suffix gives
 * way before it, so neither runs past the trigger (FUT-9274). A host may name
 * the place for its tooltip and accessible name apart from what it shows.
 * Its height and its glyphs follow one size, the header bar's control size from
 * `@12-apps/ui` unless the host passes its own (FUT-8746).
 */
import { Tooltip } from '@12-apps/ui/data-display/Tooltip';
import { Button } from '@12-apps/ui/form/Button';
import { HEADER_CONTROL, HEADER_CONTROL_XXS_MAX_WIDTH, type HeaderControlRung } from '@12-apps/ui/form/HeaderButton';
import { Icon, type IconGlyph, type IconName } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { Text } from '@12-apps/ui/typography/Text';
import { useState, type ComponentRef, type JSX, type RefObject } from 'react';

/** How the trigger shows the place: `auto` is the name, or the icon below 640 px. */
export type TenantSwitcherTriggerShape = 'auto' | 'named' | 'icon';

/** Below this width an `auto` trigger is the place's icon and the chevron (the phone's bar). */
const PHONE_PX = 640;
/** The name's widest, in design px: past it the name ends in an ellipsis. */
const NAME_MAX_WIDTH = 220;
/**
 * How much faster the suffix gives way than the name: flex shrinks each by its
 * width times this factor, so the suffix is cut first and the name only after.
 */
const SUFFIX_SHRINK = 1000;
/** The icon of a phone's trigger when the host gives none. */
const DEFAULT_ICON: IconName = 'Home';

/**
 * The trigger's size: its height and its glyphs' size, in design px, and the
 * same pair on the narrowest phones (`xxs`, up to `HEADER_CONTROL_XXS_MAX_WIDTH`).
 * `HEADER_CONTROL` from `@12-apps/ui/form/HeaderButton` is one, and the default.
 */
export interface TenantSwitcherTriggerSize extends HeaderControlRung {
  readonly xxs: HeaderControlRung;
}

/** The rung of `size` a window this narrow draws: `xxs` up to the ui's own width. */
function useRung(size: TenantSwitcherTriggerSize): HeaderControlRung {
  return useCompact(HEADER_CONTROL_XXS_MAX_WIDTH + 1) ? size.xxs : size;
}

/**
 * The suffix as drawn: its spaces at either end kept (no-break), since a
 * flex item drops a plain space at its edge.
 */
function keptSpaces(suffix: string): string {
  return suffix.replace(/^ +| +$/gu, (spaces) => '\u00A0'.repeat(spaces.length));
}

interface SwitcherTriggerProps {
  readonly name: string;
  /** Drawn after the name; it gives way before the name, cut with an ellipsis. */
  readonly nameSuffix: string | undefined;
  /** The whole place, as the tooltip reads it. */
  readonly tooltip: string;
  readonly label: string;
  readonly shape: TenantSwitcherTriggerShape;
  readonly icon: IconName | undefined;
  /** An imported glyph for the place, drawn where `icon` would be; it wins over `icon`. */
  readonly iconGlyph: IconGlyph | undefined;
  readonly size: TenantSwitcherTriggerSize | undefined;
  readonly open: boolean;
  readonly anchor: RefObject<ComponentRef<typeof Button> | null>;
  readonly onToggle: () => void;
}

/** The name, cut with an ellipsis; a suffix after it gives way first. `line`: the name a caption, as a line of its own. */
function TriggerName({
  name,
  nameSuffix,
  line,
}: {
  readonly name: string;
  readonly nameSuffix: string | undefined;
  readonly line: boolean;
}): JSX.Element {
  const variant = line ? 'caption' : undefined;
  const text = (
    <Text truncate variant={variant} dataTestId="switcher-trigger-name">
      {name}
    </Text>
  );
  if (!nameSuffix) return text;
  return (
    <Box direction="row" align="center" minWidth={0}>
      {text}
      <Box shrink={SUFFIX_SHRINK} minWidth={0}>
        <Text truncate variant={variant} dataTestId="switcher-trigger-suffix">
          {keptSpaces(nameSuffix)}
        </Text>
      </Box>
    </Box>
  );
}

/** The place's mark: the host's glyph, else its named icon, else `fallback` (none when that is absent too). */
function PlaceMark({
  icon,
  iconGlyph,
  fallback,
  glyph,
  dataTestId,
}: {
  readonly icon: IconName | undefined;
  readonly iconGlyph: IconGlyph | undefined;
  readonly fallback: IconName | undefined;
  readonly glyph: number;
  readonly dataTestId: string;
}): JSX.Element | null {
  if (iconGlyph) return <Icon glyph={iconGlyph} size={glyph} dataTestId={dataTestId} />;
  const name = icon ?? fallback;
  return name ? <Icon name={name} size={glyph} dataTestId={dataTestId} /> : null;
}

/** The button that opens the switcher, named `label`, its tooltip `tooltip`. */
export function SwitcherTrigger({
  name,
  nameSuffix,
  tooltip,
  label,
  shape,
  icon,
  iconGlyph,
  size = HEADER_CONTROL,
  open,
  anchor,
  onToggle,
}: SwitcherTriggerProps): JSX.Element {
  const phone = useCompact(PHONE_PX);
  const rung = useRung(size);
  const iconOnly = shape === 'icon' || (shape === 'auto' && phone);
  // A named trigger on a phone sits under the brand: the name has the line's room, not a box's.
  const line = shape === 'named' && phone;
  // Held here so it closes as the switcher opens: the hover or focus that opened it would leave it over the panel.
  const [hint, setHint] = useState(false);
  return (
    <Tooltip title={tooltip} open={hint && !open} onOpen={() => setHint(true)} onClose={() => setHint(false)}>
      <Button
        ref={anchor}
        // A line under the brand is bare text, as the brand above it; a box elsewhere.
        variant={line ? 'text' : 'ghost'}
        color="neutral"
        icon={<Icon name="KeyboardArrowDown" size={rung.glyph} dataTestId="switcher-trigger-chevron" />}
        iconPosition="right"
        minTapHeight={rung.size}
        {...(line ? { paddingX: 0 } : {})}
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
          <PlaceMark icon={icon} iconGlyph={iconGlyph} fallback={DEFAULT_ICON} glyph={rung.glyph} dataTestId="switcher-trigger-mark" />
        ) : (
          <Box direction="row" align="center" gap={0.75} maxWidth={NAME_MAX_WIDTH} minWidth={0}>
            {line ? null : (
              <PlaceMark icon={icon} iconGlyph={iconGlyph} fallback={undefined} glyph={rung.glyph} dataTestId="switcher-trigger-glyph" />
            )}
            <TriggerName name={name} nameSuffix={nameSuffix} line={line} />
          </Box>
        )}
      </Button>
    </Tooltip>
  );
}
