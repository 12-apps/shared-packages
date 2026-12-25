/**
 * A server-mode grid never sends the host's own URL back to it (FUT-8766).
 *
 * A `syncState` is the host's URL speaking, and the host already fetches by
 * it. Emitting it back through `onQueryChange` made the grid a second writer of
 * the URL: on the team screen its debounced echo of an older search landed
 * after the screen's own box wrote a newer one, and put the old one back. A
 * change made inside the grid is the grid's to report, and still is.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "./test-utils";

import { DataViewsGrid } from "../DataViewsGrid";
import type { DataViewColumn, DataViewQuery, DataViewServer, DataViewSyncState } from "../data-views-types";

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
}

const rows: Row[] = [{ id: "1", name: "Ana" }];
const columns: DataViewColumn<Row>[] = [{ id: "name", header: "Nome", accessor: "name", searchable: true }];

const url = (search: string): DataViewSyncState => ({ search, pills: {}, ranges: {}, sortBy: [] });

function Grid(props: { server: DataViewServer; syncState: DataViewSyncState }): React.JSX.Element {
  return (
    <DataViewsGrid<Row>
      rows={rows}
      columns={columns}
      fields={[]}
      getRowId={(row) => row.id}
      testIdPrefix="people"
      alwaysShowSearch
      inlineFilters
      server={props.server}
      syncState={props.syncState}
    />
  );
}

/** A host that records every query the grid emits into `emitted`. */
function recordingServer(emitted: DataViewQuery[]): DataViewServer {
  return { totalCount: 1, page: 1, pageSize: 20, onQueryChange: (query) => emitted.push(query) };
}

const searchInput = (): HTMLInputElement => screen.getByTestId("people-search-all") as HTMLInputElement;

function commitSearch(term: string): void {
  fireEvent.change(searchInput(), { target: { value: term } });
  fireEvent.keyDown(searchInput(), { key: "Enter" });
}

describe("DataViewsGrid server mode — the host's URL is not emitted back (FUT-8766)", () => {
  it("applies a syncState change without emitting it", async () => {
    const emitted: DataViewQuery[] = [];
    const server = recordingServer(emitted);
    const { rerender } = render(<Grid server={server} syncState={url("")} />);

    rerender(<Grid server={server} syncState={url("zzz")} />);
    await waitFor(() => expect(searchInput().value).toBe("zzz"));
    rerender(<Grid server={server} syncState={url("NOVA")} />);
    await waitFor(() => expect(searchInput().value).toBe("NOVA"));

    expect(emitted).toEqual([]);
  });

  it("still emits a change made in the grid, right after a syncState one", async () => {
    const emitted: DataViewQuery[] = [];
    const server = recordingServer(emitted);
    const { rerender } = render(<Grid server={server} syncState={url("")} />);

    rerender(<Grid server={server} syncState={url("zzz")} />);
    await waitFor(() => expect(searchInput().value).toBe("zzz"));
    commitSearch("ana");

    await waitFor(() => expect(emitted.map((query) => query.search)).toEqual(["ana"]));
  });

  it("still emits a grid change back to the value a syncState brought earlier", async () => {
    const emitted: DataViewQuery[] = [];
    const server = recordingServer(emitted);
    const { rerender } = render(<Grid server={server} syncState={url("")} />);

    rerender(<Grid server={server} syncState={url("zzz")} />);
    await waitFor(() => expect(searchInput().value).toBe("zzz"));
    commitSearch("ana");
    await waitFor(() => expect(emitted.map((query) => query.search)).toEqual(["ana"]));
    commitSearch("zzz");

    await waitFor(() => expect(emitted.map((query) => query.search)).toEqual(["ana", "zzz"]));
  });

  it("does not swallow the next grid change after a syncState that changed nothing", async () => {
    const emitted: DataViewQuery[] = [];
    const server = recordingServer(emitted);
    const { rerender } = render(<Grid server={server} syncState={url("")} />);

    // A new reference carrying the state the grid already has.
    rerender(<Grid server={server} syncState={url("")} />);
    commitSearch("ana");

    await waitFor(() => expect(emitted.map((query) => query.search)).toEqual(["ana"]));
  });
});
