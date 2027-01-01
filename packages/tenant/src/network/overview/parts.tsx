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
import { Fragment, useEffect, useState, type JSX } from 'react';

import { useFocusPlace, type FocusPlace } from '../../lifecycle/react/focus-place';
import { isContainer, opensRow, rowUnitCount, type TenantNetworkNode } from '../tree-model';
import type { TenantOverviewCopy } from './copy';
import {
  rowFigure,
  shownGroups,
  sumUnder,
  type TenantOverviewNotice,
  type TenantOverviewNoticeGroup,
  type TenantOverviewValues,
} from './model';
import { useFigureColumns, type FigureColumns } from './figure-columns';
import { columnCell, DEPTH_STEP, depthIndent, FIGURE_ONE_LINE, figureCell, rowLine, TOGGLE_CELL } from './row-line';
import { TableLine } from './table-line';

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
    // A long name wraps inside the button, whose box may be no wider than the path.
    <Box direction="column" shrink={1} minWidth={0}>
      <Button variant="text" inline wrapLabel onClick={() => onOpenPlace(id)} dataTestId={id === null ? 'tenant-overview-path-every-top' : `tenant-overview-path-${id}`}>
        {name}
      </Button>
    </Box>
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
              <Stack key={figure.key} gap={0.5} shrink={1} minWidth={0} dataTestId={`tenant-overview-figure-${figure.key}`}>
                <Text color="secondary" size="sm">
                  {figure.label}
                </Text>
                {/* The lead is whole on one line, smaller only where it would not fit: 44 px broke "R$ 11.234.566,99" at 390 (FUT-9782). */}
                <Text variant="figure" tabularNums {...(index === 0 ? { size: 44, fitLine: true } : { wrapAnywhere: true })}>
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
  return !isContainer(node) && !given ? none : figure.format(total, units);
}

interface RowProps {
  readonly copy: TenantOverviewCopy;
  readonly node: TenantNetworkNode;
  readonly depth: number;
  readonly open: boolean;
  readonly hasGroups: boolean;
  readonly compact: boolean;
  readonly columns: readonly TenantOverviewFigure[];
  /** The one decision of the table: its columns' widths, and whether they are stacked. */
  readonly layout: FigureColumns;
  readonly values: TenantOverviewValues;
  readonly onToggle: () => void;
  readonly onOpen: () => void;
}

function RowName({ copy, node, depth, open, hasGroups, compact, onToggle, onOpen }: Omit<RowProps, 'columns' | 'layout' | 'values'>): JSX.Element {
  const { place } = node;
  const unit = !isContainer(node);
  const count = rowUnitCount(node);
  const opens = opensRow(node);
  return (
    // The depth's step is the name's alone: the figures keep the header's columns however deep the row is.
    <Box direction="row" align="center" gap={1} grow={1} minWidth={0} pl={depth * DEPTH_STEP[compact ? 'compact' : 'wide']}>
      {!opens && hasGroups ? <Box width={TOGGLE_CELL} shrink={0} /> : null}
      {!opens ? null : (
        <Box direction="column">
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
        </Box>
      )}
      <Box direction="row" align="baseline" gap={1} wrap shrink={1} minWidth={0}>
        {/* A text Button writes a neutral label in a lightened grey that reads 3.9:1 on a dark row (FUT-8365 U1-1):
            the name is the row's body ink, as every other word of the row, and only the target is a button.
            It says that it shrinks: a browser's does unasked, a device's kept a long name on one line out of the card. */}
        <RowButton
          aria-label={place.name}
          onClick={onOpen}
          width="auto"
          shrink={1}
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
        {count !== undefined && !compact ? (
          <Text color="secondary" size="sm" dataTestId={`tenant-overview-count-${place.id}`}>
            {copy.unitCount(count)}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

function Row(props: RowProps): JSX.Element {
  const { copy, node, depth, compact, columns, layout, values, hasGroups } = props;
  const indent = depthIndent(depth, compact ? 'compact' : 'wide');
  return (
    <List.Item bordered="bottom" py={1} dataTestId={`tenant-overview-row-${node.place.id}`}>
      {/* A table line (FUT-9280): the name beside its figures and level with them, a long one wrapping between words
          in its own cell, and the figures in fixed cells under the header's columns, for a group and a unit alike.
          Only where the row is too narrow to leave the name NAME_CELL_MIN does the line wrap: a name that fits on one
          line stays beside its figures, and a longer one takes the row, the figures under it at their columns. */}
      <TableLine
        wrapsUnder={rowLine(hasGroups || opensRow(node), layout, indent)}
        stacked={layout.stacked}
        dataTestId={`tenant-overview-line-${node.place.id}`}
        lead={<RowName {...props} />}
        cells={columns.map((figure, index) => (
          <Box key={figure.key} {...figureCell(layout.widths[index]!)}>
            {/* A figure is never cut: one line where its cell holds it, whole on two where the reader's font outgrows it. */}
            <Text align="end" tabularNums noWrap={FIGURE_ONE_LINE} dataTestId={`tenant-overview-cell-${node.place.id}-${figure.key}`} {...layout.figure(node.place.id, figure.key)}>
              {cellText(node, values, figure, copy.noFigure)}
            </Text>
          </Box>
        ))}
      />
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

interface DrawnRow {
  readonly node: TenantNetworkNode;
  readonly depth: number;
  readonly isOpen: boolean;
}

/** The rows on the screen, in order: each place, and under an open group its own, at any depth. */
function drawnRows(nodes: readonly TenantNetworkNode[], open: ReadonlySet<string>, depth: number): DrawnRow[] {
  return nodes.flatMap((node) => {
    const isOpen = opensRow(node) && open.has(node.place.id);
    return [{ node, depth, isOpen }, ...(isOpen ? drawnRows(node.children, open, depth + 1) : [])];
  });
}

/** The open place's table: its places, a group's rows summed at any depth. */
export function OverviewTable(props: TableProps): JSX.Element {
  const { copy, node, root, compact, figures, values, open, onToggle, onOpenPlace, onOpenUnit } = props;
  const columns = figures.filter((figure) => figure.column !== undefined);
  const hasGroups = props.rows.some(opensRow);
  const rows = drawnRows(props.rows, open, 0);
  const layout = useFigureColumns(
    rows.map(({ node: { place } }) => place.id),
    columns.map(({ key }) => key),
  );
  return (
    <Card variant="outlined" dataTestId="tenant-overview-table">
      <CardContent>
        <Box pb={1} bordered="bottom" {...layout.line}>
          {/* The header is a line as a row is: an open group's name, too long to sit beside the columns, takes the
              line above them (FUT-9635 R1-U1: it had 60 px at 390 and broke into five lines). */}
          <TableLine
            wrapsUnder={rowLine(false, layout)}
            stacked={layout.stacked}
            lead={
              <Box grow={1} minWidth={0}>
                <Text color="secondary" size="sm" weight="medium" wrapAnywhere dataTestId="tenant-overview-places-column">
                  {root || !node ? copy.placesColumn : node.place.name}
                </Text>
              </Box>
            }
            cells={columns.map((figure, index) => (
              <Box key={figure.key} {...columnCell(layout.widths[index]!)}>
                <Text color="secondary" size="sm" weight="medium" align="end">
                  {figure.column}
                </Text>
              </Box>
            ))}
          />
        </Box>
        <List dataTestId="tenant-overview-rows">
          {rows.map(({ node: child, depth, isOpen }) => {
            const { id } = child.place;
            return (
              <Row
                key={id}
                copy={copy}
                node={child}
                depth={depth}
                open={isOpen}
                hasGroups={hasGroups || depth > 0}
                compact={compact}
                columns={columns}
                layout={layout}
                values={values}
                onToggle={() => onToggle(id)}
                onOpen={() => (isContainer(child) ? onOpenPlace(id) : onOpenUnit(id))}
              />
            );
          })}
        </List>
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
  readonly focusPlace?: FocusPlace;
}

function NoticeGroup({ copy, group, onSeeNotice, focusPlace }: NoticeGroupProps): JSX.Element {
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
            {/* A device keeps a button at the top of its row; its own box takes the row's alignment. */}
            <Box direction="column">
              <Button
                ref={index === 0 ? focusPlace?.attach : undefined}
                variant="text"
                aria-label={copy.seeLabel(notice.title, unit.name)}
                onClick={() => onSeeNotice(notice)}
                dataTestId={`tenant-overview-see-${notice.id}`}
              >
                {copy.see}
              </Button>
            </Box>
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
  const revealed = useFocusPlace();
  useEffect(() => {
    if (revealedFrom !== undefined) revealed.node()?.focus();
  }, [revealedFrom, revealed]);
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
                  focusPlace={index === revealedFrom ? revealed : undefined}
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
