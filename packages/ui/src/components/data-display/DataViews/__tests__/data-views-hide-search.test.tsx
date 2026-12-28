import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "./test-utils";

import { DataViewsGrid } from "../DataViewsGrid";
import type { DataViewColumn } from "../data-views-types";

/** `hideSearch`: a screen that owns the search draws none on the grid, and still drives it. */

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
}

const rows: Row[] = [
  { id: "1", name: "Ana" },
  { id: "2", name: "Bruno" },
];
const columns: DataViewColumn<Row>[] = [{ id: "name", header: "Nome", accessor: "name", searchable: true }];

function grid(props: { hideSearch?: boolean; inlineFilters: boolean; search?: string }): React.JSX.Element {
  return (
    <DataViewsGrid<Row>
      rows={rows}
      columns={columns}
      fields={[]}
      getRowId={(row) => row.id}
      testIdPrefix="people"
      alwaysShowSearch
      inlineFilters={props.inlineFilters}
      hideSearch={props.hideSearch}
      syncState={{ search: props.search ?? "", pills: {}, ranges: {}, sortBy: [] }}
    />
  );
}

describe.each([
  { bar: "the inline bar", inlineFilters: true },
  { bar: "the filter panel", inlineFilters: false },
])("DataViewsGrid hideSearch on $bar", ({ inlineFilters }) => {
  it("draws the search box without the prop", () => {
    render(grid({ inlineFilters }));
    expect(screen.getByTestId("people-search-all")).toBeInTheDocument();
  });

  it("draws none with it, and still filters by the search it is given", async () => {
    render(grid({ inlineFilters, hideSearch: true, search: "bru" }));
    await waitFor(() => expect(screen.queryByTestId("people-search-all")).not.toBeInTheDocument());
    expect(screen.getByText("Bruno")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Ana")).not.toBeInTheDocument());
  });
});
