// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { PixQr } from "../components/checkout/pix-parts";

vi.mock("../components/checkout/pix-qr-code", () => {
  throw new Error("QR encoder chunk unavailable");
});

afterEach(cleanup);

it("keeps the Pix copy controls when the QR chunk fails", async () => {
  render(
    <>
      <PixQr payload="synthetic-pix-payload" size={128} alt="Pix payment QR" />
      <button>Copy Pix code</button>
    </>,
    { onCaughtError: () => undefined },
  );

  await waitFor(() => expect(screen.queryByRole("img", { name: "Pix payment QR" })).toBeNull());
  expect(screen.getByRole("button", { name: "Copy Pix code" })).not.toBeNull();
});
