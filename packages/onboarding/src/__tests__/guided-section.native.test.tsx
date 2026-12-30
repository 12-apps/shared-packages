import { Button } from "@12-apps/ui/form/Button";
import { UiProvider } from "@12-apps/ui/provider";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FRESH, guidedFlow } from "./guided-fixture";

/** The guided flow in a React Native app: the native half of `@12-apps/ui`, and no theme of the web's. */

const flowOnDevice = () => guidedFlow((label, onPress) => <Button onClick={onPress}>{label}</Button>);

describe("GuidedSection on a device", () => {
  it("walks from the landing to the summary, saving each move", async () => {
    const { page, store } = flowOnDevice();
    render(<UiProvider>{page}</UiProvider>);
    expect(screen.getByText("Connect the provider first.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(await screen.findByTestId("guided-step-connect")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByTestId("guided-step-confirm")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finish acme" }));

    expect(await screen.findByText("Payments connected")).toBeTruthy();
    expect(store.save.mock.calls.map(([patch]) => patch.status)).toEqual(["in_progress", "in_progress", "completed"]);
  });

  it("opens the finished flow's own content, and starts it over from there", async () => {
    const { store, flow, Provider, Section } = flowOnDevice();
    render(
      <UiProvider>
        <Provider initialState={{ ...FRESH, status: "completed", step: "confirm" }}>
          <Section {...flow} />
        </Provider>
      </UiProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(await screen.findByRole("button", { name: "Restart" }));
    expect(await screen.findByRole("button", { name: "Start" })).toBeTruthy();
    expect(store.dismiss).toHaveBeenCalledTimes(1);
  });

  it("draws the reset in the middle, under a line across the section", async () => {
    const { page, store } = flowOnDevice();
    render(<UiProvider>{page}</UiProvider>);
    const reset = screen.getByTestId("guided-dev-reset");
    const row = reset.parentElement as HTMLElement;
    expect(getComputedStyle(row).justifyContent).toBe("center");
    expect(getComputedStyle(row).borderTopWidth).toBe("1px");
    fireEvent.click(reset);
    expect(await screen.findByRole("button", { name: "Start" })).toBeTruthy();
    expect(store.reset).toHaveBeenCalledTimes(1);
  });
});
