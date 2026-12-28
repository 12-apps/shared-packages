import React, { useEffect, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { Icon } from '../../../icons/Icon.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../../layout/Box/Box.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import type { DropdownMenuItem } from '../../navigation/DropdownMenu/DropdownMenu.types.native';

import { TABLE_INK } from './Table.ink';
import { priorityHidden, tableWidthClass } from './Table.responsive';
import type { ColumnConfig, TableLabels } from './Table.types.native';

/**
 * Responsive mode on native: the window's width picks the class, the shared
 * rule (`Table.responsive.ts`) the columns it hides, and the caller's menu
 * can show them again until the class or the priorities change, as on the web.
 */
export const useResponsiveColumns = (
  columns: ColumnConfig[],
  responsive: boolean,
  columnPriorities: number[] | undefined,
) => {
  const widthClass = tableWidthClass(useWindowDimensions().width);
  const priorities = responsive ? columnPriorities : undefined;
  const [hidden, setHidden] = useState<number[]>(() => priorityHidden(priorities, columns.length, widthClass));
  // Keyed on the priorities' values, not the array: a caller writing them
  // inline hands a new array every render, which must not undo a toggle.
  const order = priorities?.join(',');
  useEffect(() => {
    setHidden(priorityHidden(order === undefined ? undefined : order.split(',').map(Number), columns.length, widthClass));
  }, [order, columns.length, widthClass]);
  return {
    visibleColumns: columns.filter((_, index) => !hidden.includes(index)),
    hidden,
    setHidden,
    mobile: widthClass === 'mobile',
  };
};

/**
 * The web's `ColumnToggleMenu`: a labelled button in the table's top right
 * corner opening a menu with one entry per column, each with a box that is
 * filled while the column shows. A press flips the column and leaves the menu
 * open; the backdrop, Escape and the Android back button close it (the native
 * `DropdownMenu`'s modal).
 */
export const ColumnMenu: React.FC<{
  columns: ColumnConfig[];
  hidden: number[];
  onChange: (hidden: number[]) => void;
  labels: TableLabels;
  /** The bar's measure: the table takes its height out of `containerHeight` (FUT-8556). */
  onLayout?: (event: LayoutChangeEvent) => void;
  testID: string;
}> = ({ columns, hidden, onChange, labels, onLayout, testID }) => {
  const items: DropdownMenuItem[] = columns.map((column, index) => {
    const shown = !hidden.includes(index);
    return {
      id: column.key,
      label: column.label,
      dataTestId: `${testID}-column-${column.key}`,
      checked: shown,
      icon: (
        <Icon
          name={shown ? 'CheckBox' : 'CheckBoxOutlineBlank'}
          size="sm"
          color={shown ? TABLE_INK.columnShown : TABLE_INK.columnHidden}
          testID={`${testID}-column-${column.key}-${shown ? 'shown' : 'hidden'}`}
        />
      ),
      onClick: () => onChange(shown ? [...hidden, index] : hidden.filter(at => at !== index)),
    };
  });
  return (
    <Box testID={`${testID}-column-bar`} direction="row" justify="end" pt={1} pr={1} onLayout={onLayout}>
      <DropdownMenu
        size="sm"
        items={items}
        closeOnItemClick={false}
        testID={`${testID}-column-menu`}
        trigger={
          <Button
            variant="text"
            size="sm"
            aria-label={labels.columnMenu}
            dataTestId={`${testID}-column-toggle`}
            icon={<Icon name="MoreVert" size="sm" />}
          />
        }
      />
    </Box>
  );
};
