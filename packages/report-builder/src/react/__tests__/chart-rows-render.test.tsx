// @vitest-environment jsdom
import { cleanup, render as rtlRender, screen } from "@testing-library/react";
import type { JSX, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PT_BR_REPORT_ENGINE_COPY } from "../../pt-BR";
import { PT_BR_BLANK_BLOCK_TEMPLATE_COPY } from "../../server/pt-BR";
import { PT_BR_REPORT_SCREENS_COPY } from "../pt-BR";
import { ReportRenderView } from "../report-render";
import type { ReportRender } from "../reports-api";
import { httpTransport } from "../transport";
import { ReportBuilderProvider } from "../transport-context";

vi.mock("@12-apps/ui/charts", () => ({
  SpecChart: ({ data }: { data: unknown }) => <output data-testid="drawn">{JSON.stringify(data)}</output>,
}));

afterEach(cleanup);

function Wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <ReportBuilderProvider
      transport={httpTransport({ errors: PT_BR_REPORT_SCREENS_COPY.errors })}
      tenantSlug="acme"
      surface={{ systemReports: [], systemDashboards: [], sections: [], blockTemplates: [], timeZone: "UTC" }}
      copy={{ engine: PT_BR_REPORT_ENGINE_COPY, blankTemplate: PT_BR_BLANK_BLOCK_TEMPLATE_COPY, screens: PT_BR_REPORT_SCREENS_COPY }}
    >
      {children}
    </ReportBuilderProvider>
  );
}

const render = (ui: JSX.Element) => rtlRender(ui, { wrapper: Wrapper });

const CHART: Extract<ReportRender, { kind: "chart" }> = {
  kind: "chart",
  chartSpec: { type: "donut", xAxis: { key: "genre" }, series: [{ key: "total", label: "Exemplares" }] },
  tableColumns: [
    { key: "genre", label: "Gênero", format: "text", valueLabels: { NOV: "Romance", POE: "Poesia" } },
    { key: "total", label: "Exemplares", format: "integer" },
  ],
  rows: [{ genre: "NOV", total: 8 }, { genre: "POE", total: 7 }],
};
const CHART_ROWS = [{ genre: "Romance", total: 8 }, { genre: "Demais (2)", total: 7 }];

describe("ReportRenderView: the rows a chart is drawn from", () => {
  it("draws the chart rows", () => {
    render(<ReportRenderView render={{ ...CHART, chartRows: CHART_ROWS }} dataTestId="r" />);
    expect(JSON.parse(screen.getByTestId("drawn").textContent ?? "")).toEqual(CHART_ROWS);
  });

  it("draws the rows of a payload made before chart rows existed", () => {
    render(<ReportRenderView render={CHART} dataTestId="r" />);
    expect(JSON.parse(screen.getByTestId("drawn").textContent ?? "")).toEqual(CHART.rows);
  });

  it("lists every value in the table, never the fold", () => {
    render(<ReportRenderView render={{ ...CHART, chartRows: CHART_ROWS }} dataTestId="r" asTable />);
    const cells = screen.getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells).toEqual(["Romance", "8", "Poesia", "7"]);
  });
});
