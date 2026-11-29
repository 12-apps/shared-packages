// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { PixQr } from "../components/checkout/pix-parts";

afterEach(cleanup);

it("renders the Pix QR encoder after mounting its accessible frame", async () => {
  render(<PixQr payload="synthetic-pix-payload" size={128} alt="Pix payment QR" />);

  const frame = screen.getByRole("img", { name: "Pix payment QR" });
  await waitFor(() => expect(frame.querySelector("svg")).not.toBeNull());
});
