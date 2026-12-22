// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EN_US_FEATURE_FLAGS_COPY as COPY } from "../en-US";
import { createWebFeatureFlags, type FeatureFlagsApiClient } from "../index";
import { describeSharedPage } from "./page-suite";

/** The shared page through the web `@12-apps/ui`, and what only the web has. */
describeSharedPage("web");

const GRANT = {
  userId: "u1",
  email: "ana@example.com",
  name: null,
  flagKey: "beta",
  enabled: false,
  note: null,
  grantedBy: "root@example.com",
  updatedAt: "2026-08-20T12:00:00.000Z",
};

async function openBeta(): Promise<FeatureFlagsApiClient> {
  const flag = { key: "beta", label: "Beta area", description: null, grantCount: 3, enabledCount: 2 };
  const api: FeatureFlagsApiClient = {
    listFlags: () => Promise.resolve({ flags: [flag], orphans: [] }),
    listGrants: () => Promise.resolve({ items: [GRANT], page: 1, perPage: 20, total: 1 }),
    grantByEmail: vi.fn(() => Promise.resolve({ grant: GRANT })),
    setGrant: () => Promise.resolve({ grant: GRANT }),
    revoke: () => Promise.resolve(),
  };
  const { page: Page } = createWebFeatureFlags({ api, copy: COPY });
  render(<Page />);
  fireEvent.click(await screen.findByTestId("ff-flag-beta"));
  await screen.findByTestId("ff-grant-u1");
  return api;
}

afterEach(cleanup);

describe("the web page alone", () => {
  it("submits its form, which is what Enter in a field does", async () => {
    const api = await openBeta();
    fireEvent.change(screen.getByTestId("ff-add-email"), { target: { value: "bia@example.com" } });
    const submit = screen.getByTestId<HTMLButtonElement>("ff-add-submit");
    expect(submit.type).toBe("submit");
    expect(submit.form).toBe(screen.getByTestId<HTMLInputElement>("ff-add-email").form);
    fireEvent.submit(screen.getByTestId<HTMLInputElement>("ff-add-email").form as HTMLFormElement);
    await waitFor(() => expect(api.grantByEmail).toHaveBeenCalledWith("beta", { email: "bia@example.com" }));
  });

  it("carries the numbers and states the packaged journeys read", async () => {
    await openBeta();
    const tally = screen.getByTestId("ff-flag-tally-beta");
    expect(tally.getAttribute("data-grant-count")).toBe("3");
    expect(tally.getAttribute("data-enabled-count")).toBe("2");
    expect(tally.contains(screen.getByTestId("ff-flag-beta"))).toBe(true);
    expect(screen.getByTestId("ff-grant-u1").getAttribute("data-enabled")).toBe("false");
  });
});
