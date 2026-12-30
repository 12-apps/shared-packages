/** @vitest-environment jsdom */
import type { ComponentProps } from "react";

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MarketingConsentSetting, type ConsentCardSlot } from "../account-setting";
import { held, refused, transportOf, withClient } from "./render";

const copy = { title: "News from stores", intro: "Who may write to you.", failed: "Not saved." };
const Card = ({ title, intro, testId, children }: ComponentProps<ConsentCardSlot>) => (
  <section data-testid={testId}>
    <h2>{title}</h2>
    <p>{intro}</p>
    {children}
  </section>
);
const rows = (granted: boolean) => [
  { tenantSlug: "store-a", storeName: "Store A", granted },
  { tenantSlug: "store-b", storeName: "Store B", granted: false },
];
const toggle = (name = "Store A") => screen.getByRole<HTMLInputElement>("checkbox", { name });

/** The list as the server holds it, and a switch that answers when the test says. */
function account(granted: boolean) {
  const server = { granted };
  const put = held<unknown>();
  const { request, transport } = transportOf((_path, init) => (init ? put.promise : Promise.resolve(rows(server.granted))));
  withClient(<MarketingConsentSetting copy={copy} transport={transport} Card={Card} />);
  return { server, put, request };
}

afterEach(cleanup);

describe("MarketingConsentSetting", () => {
  it.each([["no row", []], ["an answer that is not the list", { error: "signed out" }]])("draws nothing for %s", async (_case, answer) => {
    const list = held<unknown>();
    const { request, transport } = transportOf(() => list.promise);
    const { container } = withClient(<MarketingConsentSetting copy={copy} transport={transport} Card={Card} />);
    await list.resolve(answer);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(container.innerHTML).toBe("");
  });

  it.each([true, false])("shows each store's switch (on: %s) in the host's card", async (granted) => {
    account(granted);
    const card = await screen.findByTestId("account-marketing-consents");
    expect(card.contains(toggle())).toBe(true);
    expect(toggle().checked).toBe(granted);
    expect(toggle("Store B").checked).toBe(false);
    expect(screen.getByRole("heading", { name: "News from stores" })).toBeTruthy();
    expect(screen.getByText("Who may write to you.")).toBeTruthy();
    expect(screen.getByTestId("account-marketing-consent-store-a")).toBeTruthy();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it.each([true, false])("saves a tap (from on: %s): that switch waits, the other does not, and the list is read again", async (granted) => {
    const { server, put, request } = account(granted);
    await screen.findByTestId("account-marketing-consents");
    fireEvent.click(toggle());
    expect(request.mock.calls.at(-1)).toEqual(["/base/marketing-consents", { method: "PUT", body: { tenantSlug: "store-a", granted: !granted } }]);
    expect(toggle().disabled).toBe(true);
    expect(toggle("Store B").disabled).toBe(false);
    expect(toggle().checked).toBe(granted);
    server.granted = !granted;
    await put.resolve(null);
    await waitFor(() => expect(toggle().disabled).toBe(false));
    expect(toggle().checked).toBe(!granted);
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("says a refused tap, keeps the switch as it was, and takes the words back at the next tap", async () => {
    const page = account(true);
    await screen.findByTestId("account-marketing-consents");
    fireEvent.click(toggle());
    await page.put.reject(refused(409));
    expect((await screen.findByRole("alert")).textContent).toBe("Not saved.");
    expect(toggle().disabled).toBe(false);
    expect(toggle().checked).toBe(true);
    fireEvent.click(toggle());
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
    expect((await screen.findByRole("alert")).textContent).toBe("Not saved.");
  });
});
