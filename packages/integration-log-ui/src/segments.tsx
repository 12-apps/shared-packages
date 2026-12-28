import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';
import { Fragment, type JSX } from 'react';

import { WRAPS_TABS, useTabKeys } from './platform';

/** The focus ring of a segment, drawn OUTSIDE it: on the solid chosen one a ring in its own colour would not show. */
const FOCUS_RING = { width: 2, offset: 2 } as const;

interface Segment<T extends string> {
  value: T;
  label: string;
  testId: string;
}

interface SegmentsProps<T extends string> {
  /** What the group chooses, read out before its parts. */
  label: string;
  segments: readonly Segment<T>[];
  value: T;
  /** Called with a part that is not the chosen one. */
  onChange: (value: T) => void;
}

interface PartProps<T extends string> {
  segment: Segment<T>;
  selected: boolean;
  onChange: (value: T) => void;
  /** Present on a tab: the panel it opens. */
  panelId?: string;
}

/** What a part tells assistive technology: a pressed button, or a tab with one stop for the whole list. */
function partAria(selected: boolean, panelId: string | undefined) {
  if (panelId === undefined) return { 'aria-pressed': selected };
  return { role: 'tab', 'aria-selected': selected, 'aria-controls': panelId, tabIndex: selected ? 0 : -1 } as const;
}

/** A tab's label wraps inside its segment when a reader's text is too large for the row; a button's stays on one line. */
function Label({ segment, selected, tab }: { segment: Segment<string>; selected: boolean; tab: boolean }): JSX.Element {
  const text = (
    <Text
      size={tab ? 13 : 'sm'}
      weight="medium"
      noWrap={!tab}
      align={tab ? 'center' : undefined}
      color={selected ? 'primary' : 'neutral'}
      ink={selected ? 'onFill' : undefined}
    >
      {segment.label}
    </Text>
  );
  if (!tab) return text;
  return (
    <Box component="span" shrink={1} minWidth={0}>
      {text}
    </Box>
  );
}

function Part<T extends string>({ segment, selected, onChange, panelId }: PartProps<T>): JSX.Element {
  return (
    <BoxButton
      type="button"
      onClick={() => {
        if (!selected) onChange(segment.value);
      }}
      {...partAria(selected, panelId)}
      data-tab={panelId === undefined ? undefined : segment.value}
      dataTestId={segment.testId}
      direction="row"
      align="center"
      justify="center"
      // Two tabs on a row each fill it; on one row the list is as wide as its parts.
      grow={panelId !== undefined && WRAPS_TABS ? 1 : 0}
      shrink={1}
      // A 40px touch target on a phone.
      minHeight={40}
      minWidth={40}
      px={panelId === undefined ? 0.75 : 1}
      py={0}
      bordered
      borderColor="transparent"
      radius="1x"
      bg={selected ? 'primary' : 'transparent'}
      cursor="pointer"
      focusRing={FOCUS_RING}
    >
      <Label segment={segment} selected={selected} tab={panelId !== undefined} />
    </BoxButton>
  );
}

function parts<T extends string>(props: SegmentsProps<T>, panelId?: string): JSX.Element[] {
  return props.segments.map((segment, index) => (
    <Fragment key={segment.value}>
      {index > 0 ? <Box bordered="left" alignSelf="stretch" /> : null}
      <Part segment={segment} selected={segment.value === props.value} onChange={props.onChange} panelId={panelId} />
    </Fragment>
  ));
}

/** The segmented control: one choice of a few, the chosen part SOLID in the primary colour, the others plain. */
export function Segments<T extends string>(props: SegmentsProps<T>): JSX.Element {
  return (
    <Box role="group" aria-label={props.label} direction="row" shrink={0} bg="paper" bordered radius="1x">
      {parts(props)}
    </Box>
  );
}

/** The same control as the tabs of one panel: one Tab stop, and the arrow keys move between the parts. */
export function SegmentTabs<T extends string>(props: SegmentsProps<T> & { panelId: string }): JSX.Element {
  const keys = useTabKeys(
    props.segments.map((segment) => segment.value),
    props.value,
    props.onChange,
  );
  return (
    <Box direction="row">
      <Box role="tablist" aria-label={props.label} direction="row" wrap={WRAPS_TABS} minWidth={0} maxWidth="100%" bordered radius="1x" {...keys}>
        {parts(props, props.panelId)}
      </Box>
    </Box>
  );
}
