/** @vitest-environment jsdom */
import type { ComponentProps } from "react";

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { UnsubscribePage, type ConfirmSlot, type ExitSlot } from "../unsubscribe-page";
import { held, refused, transportOf, withClient } from "./render";

const copy = {
  title: "Stop the news",
  question: (store: string | null) => `Stop news from ${store ?? "this store"}?`,
  confirm: "Stop",
  done: (store: string | null) => `No more news from ${store ?? "this store"}.`,
  bad: "This link does not work.",
  badLink: "My news",
  failed: "Try again.",
  home: "Home",
};
const Confirm = ({ disabled, onConfirm, testId, children }: ComponentProps<ConfirmSlot>) => (
  <button type="button" disabled={disabled} onClick={onConfirm} data-testid={testId}>{children}</button>
);
const Exit = ({ to, testId, children }: ComponentProps<ExitSlot>) => <a href={to} data-testid={testId}>{children}</a>;

/** The page at a token; the store's read answers `Store A`, the POST answers when the test says. */
function open(token: string, read: () => Promise<unknown> = async () => ({ valid: true, storeName: "Store A" })) {
  const post = held<unknown>();
  const { request, transport } = transportOf((_path, init) => (init ? post.promise : read()));
  withClient(<UnsubscribePage token={token} copy={copy} transport={transport} Confirm={Confirm} Exit={Exit} links={{ news: "/my/news", home: "/start" }} />);
  return { post, request };
}

const confirm = () => screen.getByTestId<HTMLButtonElement>("unsubscribe-confirm");
const exit = () => screen.getByTestId("unsubscribe-exit");

afterEach(cleanup);

describe("UnsubscribePage", () => {
  it("no token: says the link is dead, asks the server nothing, and leads to the account's news", () => {
    const { request } = open("");
    expect(screen.getByRole("main")).toBe(screen.getByTestId("unsubscribe-page"));
    expect(screen.getByRole("heading", { level: 1, name: "Stop the news" })).toBeTruthy();
    expect(screen.getByRole("status")).toBe(screen.getByTestId("unsubscribe-bad"));
    expect(screen.getByRole("status").textContent).toBe("This link does not work.");
    expect([exit().getAttribute("href"), exit().textContent]).toEqual(["/my/news", "My news"]);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(request).not.toHaveBeenCalled();
  });

  it("ask: names the store once known, and only reads", async () => {
    const { request } = open("a b/c");
    expect(screen.getByTestId("unsubscribe-ask").textContent).toBe("Stop news from this store?");
    expect(await screen.findByText("Stop news from Store A?")).toBe(screen.getByTestId("unsubscribe-ask"));
    expect([confirm().disabled, confirm().textContent]).toEqual([false, "Stop"]);
    expect(screen.queryAllByRole("status")).toHaveLength(0);
    expect(request.mock.calls).toEqual([["/base/marketing-unsubscribe?token=a%20b%2Fc"]]);
  });

  it("another link names its own store, never the one read before", async () => {
    const { transport } = transportOf(async (path) => ({ valid: true, storeName: path.endsWith("=t1") ? "Store A" : "Store B" }));
    const page = (token: string) => <UnsubscribePage token={token} copy={copy} transport={transport} Confirm={Confirm} Exit={Exit} links={{ news: "/my/news", home: "/start" }} />;
    const { rerender } = withClient(page("t1"));
    await screen.findByText("Stop news from Store A?");
    rerender(page("t2"));
    expect(await screen.findByText("Stop news from Store B?")).toBe(screen.getByTestId("unsubscribe-ask"));
  });

  it("busy, then done: posts the token once, then says so and leads home", async () => {
    const page = open("t1");
    await screen.findByText("Stop news from Store A?");
    fireEvent.click(confirm());
    expect(screen.getByTestId("unsubscribe-busy").textContent).toBe("Stop news from Store A?");
    expect(confirm().disabled).toBe(true);
    expect(page.request.mock.calls.at(-1)).toEqual(["/base/marketing-unsubscribe", { method: "POST", body: { token: "t1" } }]);
    await page.post.resolve({ unsubscribed: true });
    expect(await screen.findByRole("status")).toBe(screen.getByTestId("unsubscribe-done"));
    expect(screen.getByRole("status").textContent).toBe("No more news from Store A.");
    expect([exit().getAttribute("href"), exit().textContent]).toEqual(["/start", "Home"]);
    expect(page.request).toHaveBeenCalledTimes(2);
  });

  it("bad token: a 400 is the dead link", async () => {
    const page = open("t1", async () => ({ valid: false, storeName: null }));
    fireEvent.click(confirm());
    await page.post.reject(refused(400));
    expect(await screen.findByTestId("unsubscribe-bad")).toBe(screen.getByRole("status"));
    expect(exit().getAttribute("href")).toBe("/my/news");
  });

  it.each([["failed, a 500", 500], ["offline, no status", undefined]])("%s: keeps the button for another try", async (_case, status) => {
    const page = open("t1", () => Promise.reject(refused(status)));
    fireEvent.click(confirm());
    await page.post.reject(refused(status));
    expect((await screen.findByTestId("unsubscribe-failed")).textContent).toBe("Try again.");
    await waitFor(() => expect(confirm().disabled).toBe(false));
    expect(screen.queryAllByRole("status")).toHaveLength(0);
    expect(screen.queryAllByTestId("unsubscribe-exit")).toHaveLength(0);
  });
});
