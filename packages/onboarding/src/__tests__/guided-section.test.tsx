import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FRESH, guidedFlow } from "./guided-fixture";

const flowOnWeb = () => guidedFlow((label, onPress) => <button onClick={onPress}>{label}</button>);

describe("GuidedSection", () => {
  it("walks from the landing to the summary, saving each move", async () => {
    const { page, store } = flowOnWeb();
    render(page);
    expect(screen.getByRole("heading", { name: "Receive payments" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(await screen.findByTestId("guided-step-connect")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByTestId("guided-step-confirm")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finish acme" }));

    expect(await screen.findByText("Payments connected")).toBeTruthy();
    expect(store.save.mock.calls.map(([patch]) => [patch.status, patch.step])).toEqual([
      ["in_progress", "connect"],
      ["in_progress", "confirm"],
      ["completed", undefined],
    ]);
  });

  it("resumes on the saved step, and the reset brings the landing back", async () => {
    const { store, flow, Provider, Section } = flowOnWeb();
    render(
      <Provider initialState={{ ...FRESH, status: "in_progress", step: "confirm", data: { provider: "acme" } }}>
        <Section {...flow} />
      </Provider>,
    );
    expect(screen.getByTestId("guided-step-confirm").textContent).toBe("Finish acme");
    fireEvent.click(screen.getByTestId("guided-dev-reset"));
    expect(await screen.findByRole("button", { name: "Start" })).toBeTruthy();
    expect(store.reset).toHaveBeenCalledTimes(1);
  });

  it("hands the start to a landing of the host's own, and hides the reset unless asked", async () => {
    const { flow, Provider, Section } = flowOnWeb();
    render(
      <Provider initialState={null}>
        <Section {...flow} devReset={false} renderLanding={(start) => <button onClick={start}>Go</button>} />
      </Provider>,
    );
    expect(screen.queryByText("Receive payments")).toBeNull();
    expect(screen.queryByTestId("guided-dev-reset")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(await screen.findByTestId("guided-step-connect")).toBeTruthy();
  });
});
