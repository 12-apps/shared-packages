import { expect, it, vi } from "vitest";

import { reloadApp } from "../reload";

it("runs the host's reload in a browser too, and hands its failure back", async () => {
  const reload = vi.fn();
  await reloadApp({ reload });
  expect(reload).toHaveBeenCalledOnce();
  await expect(reloadApp({ reload: () => Promise.reject(new Error("no")) })).rejects.toThrow("no");
});
