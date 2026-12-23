import { Button } from '@12-apps/ui/form/Button';
import { ContentToolbar, FilterTrigger, MultiSelectDropdown } from '@12-apps/ui/layout/ContentToolbar';
import * as React from 'react';

import { Section } from './Section';

const ROLES = [
  { value: 'gerente', label: 'Gerente', count: 2 },
  { value: 'caixa', label: 'Caixa', count: 5 },
];

/** A toolbar filter: the menu stays open while its boxes are ticked. */
export function MultiSelectSection(): React.JSX.Element {
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set());
  return (
    <Section title="MultiSelectDropdown" testID="section-multi-select">
      <MultiSelectDropdown
        label="Papéis"
        allLabel="Todos"
        clearText="Limpar"
        clearLabel="Limpar papéis"
        extraOptionsHeading="Opções"
        options={ROLES}
        selected={selected}
        onToggle={(value, checked) =>
          setSelected((now) => new Set(checked ? [...now, value] : [...now].filter((role) => role !== value)))
        }
        onClear={() => setSelected(new Set())}
        data-testid="roles"
      />
    </Section>
  );
}

/** The list toolbar: selection on the left, the filter trigger on the right, partial select all below md. */
export function ContentToolbarSection(): React.JSX.Element {
  const [selected, setSelected] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  const total = 3;
  return (
    <Section title="ContentToolbar" testID="section-content-toolbar">
      <ContentToolbar
        selectAllText="Selecionar todos nesta página"
        clearAllText="Limpar seleção"
        selectAllLabel="Selecionar todos os aparelhos"
        hasSelection={selected > 0}
        allSelected={selected === total}
        selectedCount={selected}
        selectedCountLabel={(n) => `${n} ${n === 1 ? 'selecionado' : 'selecionados'}`}
        selectAll={() => setSelected(total)}
        clearSelection={() => setSelected(0)}
        selectAllTestId="toolbar-select-all"
        clearAllTestId="toolbar-clear-all"
        rightControls={<FilterTrigger open={open} onOpenChange={setOpen} activeCount={2} data-testid="toolbar-filters" />}
      />
      <Button size="sm" testID="toolbar-pick-one" onPress={() => setSelected(1)}>
        Marcar um
      </Button>
    </Section>
  );
}

/** A phone list with four filters at its start and one item ticked: Clear All and the count share the line with them. */
export function ContentToolbarLeadingSection(): React.JSX.Element {
  const [selected, setSelected] = React.useState(1);
  return (
    <Section title="ContentToolbar with leading controls" testID="section-content-toolbar-leading">
      <ContentToolbar
        selectAllText="Selecionar todos nesta página"
        clearAllText="Limpar seleção"
        selectAllLabel="Selecionar todos os aparelhos"
        hasSelection={selected > 0}
        allSelected={false}
        selectedCount={selected}
        selectedCountLabel={(n) => `${n} ${n === 1 ? 'selecionado' : 'selecionados'}`}
        selectAll={() => setSelected(3)}
        clearSelection={() => setSelected(0)}
        selectAllTestId="leading-select-all"
        clearAllTestId="leading-clear-all"
        leadingControls={
          <>
            <Button size="sm" variant="outline" testID="leading-categoria">
              Categoria
            </Button>
            <Button size="sm" variant="outline" testID="leading-status">
              Status
            </Button>
            <Button size="sm" variant="outline" testID="leading-estoque">
              Estoque
            </Button>
            <Button size="sm" variant="outline" testID="leading-fornecedor">
              Fornecedor
            </Button>
          </>
        }
        rightControls={<FilterTrigger open={false} onOpenChange={() => undefined} activeCount={2} />}
      />
    </Section>
  );
}
