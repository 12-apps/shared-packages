/** @vitest-environment jsdom */
import type { ComponentProps } from "react";

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MarketingConsentBox, OrderMarketingConsent, SignupConsent, type ConsentRowSlot, type StoreAsk } from "../box";
import { held, transportOf, withClient } from "./render";

const copy = { ask: (store: string) => `News from ${store}?`, askNote: "Stop at any time." };
const Row = ({ testId, children }: ComponentProps<ConsentRowSlot>) => <section data-testid={testId}>{children}</section>;
const asks: StoreAsk = { name: "Store A", gateOn: true, signedIn: false };
const row = (granted: boolean, tenantSlug = "store-a") => ({ tenantSlug, storeName: "Store A", granted });
const checkbox = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "News from Store A?" });
/** Lets a read the box should not have made reach the host's request. */
const settled = async () => {
  await act(async () => {});
};

afterEach(cleanup);

describe("MarketingConsentBox", () => {
  it.each([false, true])("shows the state it is given (%s), in the host's row, with its note", (ticked) => {
    render(<MarketingConsentBox storeName="Store A" ticked={ticked} onChange={vi.fn()} testId="box" copy={copy} Row={Row} />);
    expect(checkbox().checked).toBe(ticked);
    expect(screen.getByTestId("box").contains(checkbox())).toBe(true);
    expect(screen.getByTestId("box-note").textContent).toBe("Stop at any time.");
    expect(screen.getByTestId("box-checkbox")).toBeTruthy();
  });

  it.each([[false, true], [true, false]])("tells its form the tap (%s to %s), and holds no state of its own", (ticked, next) => {
    const onChange = vi.fn();
    render(<MarketingConsentBox storeName="Store A" ticked={ticked} onChange={onChange} testId="box" copy={copy} Row={Row} />);
    fireEvent.click(checkbox());
    expect(onChange.mock.calls).toEqual([[next]]);
    expect(checkbox().checked).toBe(ticked);
  });
});

/** Both variants, each with the store's name where its page has it. */
const variants = [
  ["OrderMarketingConsent", "checkout-marketing-consent", OrderMarketingConsent],
  ["SignupConsent", "signup-marketing-consent", (props: Parameters<typeof OrderMarketingConsent>[0]) => <SignupConsent {...props} storeName="Store A" />],
] as const;

describe.each(variants)("%s", (_name, testId, Variant) => {
  const draw = (store: StoreAsk, answer?: () => Promise<unknown>, ticked = false) => {
    const { request, transport } = transportOf(answer);
    const useStoreAsk = vi.fn(() => store);
    withClient(<Variant tenantSlug="store-a" ticked={ticked} onChange={vi.fn()} transport={transport} useStoreAsk={useStoreAsk} copy={copy} Row={Row} />);
    return { request, useStoreAsk };
  };

  it.each([false, true])("is hidden, and reads nothing, where the store does not ask (signed in: %s)", async (signedIn) => {
    const { request, useStoreAsk } = draw({ ...asks, gateOn: false, signedIn });
    await settled();
    expect(screen.queryAllByTestId(testId)).toHaveLength(0);
    expect(request).not.toHaveBeenCalled();
    expect(useStoreAsk).toHaveBeenCalledWith("store-a");
  });

  it.each([false, true])("shows the form's state (%s) to a visitor, and reads no list", async (ticked) => {
    const { request } = draw(asks, undefined, ticked);
    await settled();
    expect(screen.getByTestId(testId).contains(checkbox())).toBe(true);
    expect(checkbox().checked).toBe(ticked);
    expect(request).not.toHaveBeenCalled();
  });

  it("stays hidden for a signed-in buyer until the list is read, then asks one who has no row here", async () => {
    const list = held<unknown>();
    const { request } = draw({ ...asks, signedIn: true }, () => list.promise);
    expect(screen.queryAllByTestId(testId)).toHaveLength(0);
    await list.resolve([row(true, "store-b")]);
    expect((await screen.findByRole<HTMLInputElement>("checkbox")).checked).toBe(false);
    expect(request.mock.calls).toEqual([["/base/marketing-consents"]]);
  });

  it("asks a signed-in buyer again after a revoke", async () => {
    draw({ ...asks, signedIn: true }, async () => [row(false)]);
    expect(await screen.findByTestId(testId)).toBeTruthy();
  });

  it("is hidden for a buyer who already said yes here", async () => {
    // The other store's box, drawn from the same answer, is the sign that the list was read.
    const { transport } = transportOf(async () => [row(true)]);
    const signedIn = (): StoreAsk => ({ ...asks, signedIn: true });
    const look = { ticked: false, onChange: vi.fn(), transport, useStoreAsk: signedIn, copy };
    const Other = ({ children }: ComponentProps<ConsentRowSlot>) => <section data-testid="other">{children}</section>;
    withClient(
      <>
        <Variant {...look} tenantSlug="store-a" Row={Row} />
        <Variant {...look} tenantSlug="store-b" Row={Other} />
      </>,
    );
    await screen.findByTestId("other");
    expect(screen.queryAllByTestId(testId)).toHaveLength(0);
  });
});

describe("what only one variant asks", () => {
  const props = { ticked: false, onChange: vi.fn(), copy, Row };

  it("the checkout's draws nothing, and asks nothing of the host, with no query client", () => {
    const useStoreAsk = vi.fn(() => asks);
    render(<OrderMarketingConsent {...props} tenantSlug="store-a" transport={transportOf().transport} useStoreAsk={useStoreAsk} />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(useStoreAsk).not.toHaveBeenCalled();
  });

  it("the checkout's waits for the store's name", () => {
    withClient(<OrderMarketingConsent {...props} tenantSlug="store-a" transport={transportOf().transport} useStoreAsk={() => ({ ...asks, name: undefined })} />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it.each([["no store", "", "Store A"], ["a store with no name yet", "store-a", undefined], ["an empty name", "store-a", ""]])(
    "the sign-up's draws nothing, and asks nothing of the host, for %s",
    (_case, tenantSlug, storeName) => {
      const useStoreAsk = vi.fn(() => asks);
      withClient(<SignupConsent {...props} tenantSlug={tenantSlug} storeName={storeName} transport={transportOf().transport} useStoreAsk={useStoreAsk} />);
      expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
      expect(useStoreAsk).not.toHaveBeenCalled();
    },
  );
});
