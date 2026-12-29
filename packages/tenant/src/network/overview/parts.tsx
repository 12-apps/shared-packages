/**
 * The overview frame's pieces: the path to an open group, the figures row,
 * the table of the open place (groups opening and closing in place, the
 * same row pattern as the network screen's tree), and the notices list.
 * Each draws from the props it is given and keeps no copy of the data, so a
 * host applying an event re-renders it with no re-read.
 */
import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Card, CardContent } from '@12-apps/ui/layout/Card';
import { List } from '@12-apps/ui/layout/List';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';
import { Fragment, useEffect, useRef, useState, type JSX, type RefObject } from 'react';

import { opensRow, type TenantNetworkNode } from '../screen/model';
import type { TenantOverviewCopy } from './copy';
import {
  rowFigure,
  shownGroups,
  sumUnder,
  type TenantOverviewNotice,
  type TenantOverviewNoticeGroup,
  type TenantOverviewValues,
} from './model';

/** One number the frame shows, defined by the host. */
export interface TenantOverviewFigure {
  /** The key of the number in each unit's values. */
  readonly key: string;
  /** Its name in the figures row. */
  readonly label: string;
  /** Its table header; without one it is not a column of the table. */
  readonly column?: string;
  /** The number as shown, from the sum and how many units it covers. */
  format(total: number, units: number): string;
}

/**
 * A figure's cell width in the table, in px: wide, then on a phone, where two
 * 112 cells beside a nested unit left its name about 20 px (390 wide).
 */
const FIGURE_CELL = { wide: 112, compact: 80 } as const;
/** The toggle's place in a row, kept by a unit beside groups so names line up. */
const TOGGLE_CELL = 40;
/** Each level of a group's rows steps in by this much (spacing units), wide and on a phone. */
const DEPTH_STEP = { wide: 3, compact: 2 } as const;
/**
 * The narrowest a long name's own cell may be beside its figures, in design px
 * (9.5rem): narrower, a name of several words stacks one word a line (FUT-9280).
 */
const NAME_CELL_MIN = 152;
/** A row's `gap={1}` in px, at the theme's default spacing unit. */
const ROW_GAP = 8;

/**
 * The row width (design px) under which a name's cell would fall below
 * {@link NAME_CELL_MIN} beside its figures: the toggle's place, the name's
 * floor and every figure cell, with the gaps between them.
 */
function rowLine(toggle: boolean, cells: number, cell: number): number {
  return (toggle ? TOGGLE_CELL + ROW_GAP : 0) + NAME_CELL_MIN + ROW_GAP + cells * cell + Math.max(cells - 1, 0) * ROW_GAP;
}

interface PathProps {
  readonly copy: TenantOverviewCopy;
  readonly path: readonly TenantNetworkNode[];
  /** Whether a view of every top sits above the path: its first step, `copy.title`, goes back to it. */
  readonly underEveryTop: boolean;
  /** A place's id, or `null` for the view of every top. */
  readonly onOpenPlace: (id: string | null) => void;
}

/** A step of the path that opens a place (or, `null`, the view of every top). */
function PathStep({ id, name, onOpenPlace }: { readonly id: string | null; readonly name: string; readonly onOpenPlace: (id: string | null) => void }): JSX.Element {
  return (
    <Button variant="text" inline onClick={() => onOpenPlace(id)} dataTestId={id === null ? 'tenant-overview-path-every-top' : `tenant-overview-path-${id}`}>
      {name}
    </Button>
  );
}

/** "[<every top> ›] <top> › <group> › <subgroup>": each step before the last opens its view. */
export function OverviewPath({ copy, path, underEveryTop, onOpenPlace }: PathProps): JSX.Element {
  const steps = [...(underEveryTop ? [{ id: null, name: copy.title }] : []), ...path.map(({ place }) => ({ id: place.id, name: place.name }))];
  return (
    <Box component="nav" aria-label={copy.pathLabel} direction="row" align="center" gap={1} wrap dataTestId="tenant-overview-path">
      {steps.map((step, index) => (
        <Fragment key={step.id ?? ''}>
          {index > 0 ? (
            <Text color="secondary" aria-hidden>
              ›
            </Text>
          ) : null}
          {index === steps.length - 1 ? (
            <Text color="secondary" wrapAnywhere aria-current="page">
              {step.name}
            </Text>
          ) : (
            <PathStep id={step.id} name={step.name} onOpenPlace={onOpenPlace} />
          )}
        </Fragment>
      ))}
    </Box>
  );
}

interface FiguresProps {
  /** What the figures cover: the open place, or every top. */
  readonly scope: readonly TenantNetworkNode[];
  readonly figures: readonly TenantOverviewFigure[];
  readonly values: TenantOverviewValues;
}

/** Every figure summed over the units under the open place (or every top); the first one leads. */
export function OverviewFigures({ scope, figures, values }: FiguresProps): JSX.Element {
  return (
    <Card variant="outlined" dataTestId="tenant-overview-figures">
      <CardContent>
        <Box direction="row" align="end" gap={4} rowGap={2} wrap>
          {figures.map((figure, index) => {
            const { total, units } = sumUnder(scope, values, figure.key);
            return (
              <Stack key={figure.key} gap={0.5} minWidth={0} dataTestId={`tenant-overview-figure-${figure.key}`}>
                <Text color="secondary" size="sm">
                  {figure.label}
                </Text>
                <Text variant="figure" size={index === 0 ? 44 : undefined} tabularNums wrapAnywhere>
                  {figure.format(total, units)}
                </Text>
              </Stack>
            );
          })}
        </Box>
      </CardContent>
    </Card>
  );
}

/** A row's cell for one figure: a unit's own number, a group's sum; a unit with no number shows the host's word for it. */
function cellText(node: TenantNetworkNode, values: TenantOverviewValues, figure: TenantOverviewFigure, none: string): string {
  const { total, units, given } = rowFigure(node, values, figure.key);
  return node.place.kind === 'unit' && !given ? none : figure.format(total, units);
}

interface RowProps {
  readonly copy: TenantOverviewCopy;
  readonly node: TenantNetworkNode;
  readonly depth: number;
  readonly open: boolean;
  readonly hasGroups: boolean;
  readonly compact: boolean;
  readonly columns: readonly TenantOverviewFigure[];
  readonly values: TenantOverviewValues;
  readonly onToggle: () => void;
  readonly onOpen: () => void;
}

function RowName({ copy, node, open, hasGroups, compact, onToggle, onOpen }: Omit<RowProps, 'depth' | 'columns' | 'values'>): JSX.Element {
  const { place } = node;
  const unit = place.kind === 'unit';
  const opens = opensRow(node);
  return (
    <Box direction="row" align="center" gap={1} grow={1} minWidth={0}>
      {!opens && hasGroups ? <Box width={TOGGLE_CELL} shrink={0} /> : null}
      {!opens ? null : (
        <Button
          variant="ghost"
          color="neutral"
          size="sm"
          aria-label={copy.toggle(place.name)}
          aria-expanded={open}
          onClick={onToggle}
          icon={<Icon name={open ? 'ExpandMore' : 'ChevronRight'} />}
          dataTestId={`tenant-overview-toggle-${place.id}`}
        />
      )}
      <Box direction="row" align="baseline" gap={1} wrap minWidth={0}>
        {/* A text Button writes a neutral label in a lightened grey that reads 3.9:1 on a dark row (FUT-8365 U1-1):
            the name is the row's body ink, as every other word of the row, and only the target is a button. */}
        <RowButton
          aria-label={place.name}
          onClick={onOpen}
          width="auto"
          minHeight={TOGGLE_CELL}
          direction="row"
          align="center"
          radius="sm"
          data-testid={`tenant-overview-open-${place.id}`}
        >
          <Text weight={unit ? 'medium' : 'bold'} wrapAnywhere dataTestId={`tenant-overview-name-${place.id}`}>
            {place.name}
          </Text>
        </RowButton>
        {!unit && !compact ? (
          <Text color="secondary" size="sm" dataTestId={`tenant-overview-count-${place.id}`}>
            {copy.unitCount(node.units)}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

function Row(props: RowProps): JSX.Element {
  const { copy, node, depth, compact, columns, values, hasGroups } = props;
  const size = compact ? 'compact' : 'wide';
  const line = rowLine(hasGroups || opensRow(node), columns.length, FIGURE_CELL[size]);
  return (
    <List.Item bordered="bottom" py={1} dataTestId={`tenant-overview-row-${node.place.id}`}>
      {/* A table line (FUT-9280): the name beside its figures and level with them, a long one wrapping between words
          in its own cell, and the figures in fixed cells under the header's columns, for a group and a unit alike.
          Only where the row is too narrow to leave the name NAME_CELL_MIN does the line wrap: a name that fits on one
          line stays beside its figures, and a longer one takes the row, the figures under it at their columns. */}
      <Box container="overview-row" pl={depth * DEPTH_STEP[size]}>
        <Box
          direction="row"
          align="center"
          gap={1}
          wrap={false}
          below={{ width: line, container: 'overview-row', wrap: true }}
          dataTestId={`tenant-overview-line-${node.place.id}`}
        >
          <RowName {...props} />
          <Box direction="row" gap={1} shrink={0} ml="auto">
            {columns.map((figure) => (
              <Box key={figure.key} width={FIGURE_CELL[size]} shrink={0}>
                <Text align="end" tabularNums dataTestId={`tenant-overview-cell-${node.place.id}-${figure.key}`}>
                  {cellText(node, values, figure, copy.noFigure)}
                </Text>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </List.Item>
  );
}

interface TableProps {
  readonly copy: TenantOverviewCopy;
  /** The open network or group; absent at every top. */
  readonly node?: TenantNetworkNode;
  /** The table's top rows: the open place's children, or every top. */
  readonly rows: readonly TenantNetworkNode[];
  readonly root: boolean;
  readonly compact: boolean;
  readonly figures: readonly TenantOverviewFigure[];
  readonly values: TenantOverviewValues;
  /** The groups that are open, kept by the frame so a re-render keeps them. */
  readonly open: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
  readonly onOpenPlace: (id: string) => void;
  readonly onOpenUnit: (id: string) => void;
}

/** The open place's table: its places, a group's rows summed at any depth. */
export function OverviewTable(props: TableProps): JSX.Element {
  const { copy, node, root, compact, figures, values, open, onToggle, onOpenPlace, onOpenUnit } = props;
  const columns = figures.filter((figure) => figure.column !== undefined);
  const hasGroups = props.rows.some(opensRow);
  const rows = (nodes: readonly TenantNetworkNode[], depth: number): JSX.Element[] =>
    nodes.flatMap((child) => {
      const { id, kind } = child.place;
      const isOpen = opensRow(child) && open.has(id);
      return [
        <Row
          key={id}
          copy={copy}
          node={child}
          depth={depth}
          open={isOpen}
          hasGroups={hasGroups || depth > 0}
          compact={compact}
          columns={columns}
          values={values}
          onToggle={() => onToggle(id)}
          onOpen={() => (kind === 'unit' ? onOpenUnit(id) : onOpenPlace(id))}
        />,
        ...(isOpen ? rows(child.children, depth + 1) : []),
      ];
    });
  return (
    <Card variant="outlined" dataTestId="tenant-overview-table">
      <CardContent>
        <Box direction="row" align="center" gap={1} pb={1} bordered="bottom">
          <Box grow={1} minWidth={0}>
            <Text color="secondary" size="sm" weight="medium" wrapAnywhere dataTestId="tenant-overview-places-column">
              {root || !node ? copy.placesColumn : node.place.name}
            </Text>
          </Box>
          {columns.map((figure) => (
            <Box key={figure.key} width={FIGURE_CELL[compact ? 'compact' : 'wide']} shrink={0}>
              <Text color="secondary" size="sm" weight="medium" align="end">
                {figure.column}
              </Text>
            </Box>
          ))}
        </Box>
        <List dataTestId="tenant-overview-rows">{rows(props.rows, 0)}</List>
      </CardContent>
    </Card>
  );
}

interface NoticesProps {
  readonly copy: TenantOverviewCopy;
  readonly groups: readonly TenantOverviewNoticeGroup[];
  readonly onSeeNotice: (notice: TenantOverviewNotice) => void;
}

interface NoticeGroupProps extends Omit<NoticesProps, 'groups'> {
  readonly group: TenantOverviewNoticeGroup;
  /** Given to the first group "more" reveals: its first action takes the focus. */
  readonly focusRef?: RefObject<HTMLButtonElement | null>;
}

function NoticeGroup({ copy, group, onSeeNotice, focusRef }: NoticeGroupProps): JSX.Element {
  const { unit } = group;
  return (
    <List.Item bordered="bottom" py={2} dataTestId={`tenant-overview-notices-${unit.id}`}>
      <Stack gap={1}>
        <Text weight="semibold" wrapAnywhere>
          {unit.name}
        </Text>
        {group.notices.map((notice, index) => (
          <Box key={notice.id} direction="row" align="center" gap={2} dataTestId={`tenant-overview-notice-${notice.id}`}>
            <Stack gap={0} grow={1} minWidth={0}>
              <Text wrapAnywhere>{notice.title}</Text>
              {notice.detail ? (
                <Text color="secondary" size="sm" wrapAnywhere>
                  {notice.detail}
                </Text>
              ) : null}
            </Stack>
            <Button
              ref={index === 0 ? focusRef : undefined}
              variant="text"
              aria-label={copy.seeLabel(notice.title, unit.name)}
              onClick={() => onSeeNotice(notice)}
              dataTestId={`tenant-overview-see-${notice.id}`}
            >
              {copy.see}
            </Button>
          </Box>
        ))}
      </Stack>
    </List.Item>
  );
}

/**
 * "Needs attention": always open, by unit, the most urgent first, the rest
 * behind "more". "More" goes once pressed, so the focus moves to the first
 * unit it revealed rather than falling to the page.
 */
export function OverviewNotices({ copy, groups, onSeeNotice }: NoticesProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const { shown, more } = shownGroups(groups, expanded);
  const [revealedFrom, setRevealedFrom] = useState<number | undefined>(undefined);
  const revealed = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (revealedFrom !== undefined) revealed.current?.focus();
  }, [revealedFrom]);
  return (
    <Card variant="outlined" dataTestId="tenant-overview-attention">
      <CardContent>
        <Stack gap={1}>
          <Heading level="h2" size="h6">
            {copy.attentionHeading}
          </Heading>
          {groups.length === 0 ? (
            <Text color="secondary" dataTestId="tenant-overview-nothing">
              {copy.nothingPending}
            </Text>
          ) : (
            <List dataTestId="tenant-overview-notices">
              {shown.map((group, index) => (
                <NoticeGroup
                  key={group.unit.id}
                  copy={copy}
                  group={group}
                  onSeeNotice={onSeeNotice}
                  focusRef={index === revealedFrom ? revealed : undefined}
                />
              ))}
            </List>
          )}
          {more > 0 ? (
            <Box>
              <Button
                variant="text"
                inline
                onClick={() => {
                  setRevealedFrom(shown.length);
                  setExpanded(true);
                }}
                dataTestId="tenant-overview-more"
              >
                {copy.more(more)}
              </Button>
            </Box>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
