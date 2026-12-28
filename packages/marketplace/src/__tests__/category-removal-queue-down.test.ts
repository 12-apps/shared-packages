import { describe, expect, it } from "vitest";

import { storeWith } from "./category-removal-fixture";

/** A connection saved while the queue is down (FUT-7685): what is left to the sweep, and who is told. */

async function reconnected(failureCode: string) {
  const queue = { down: false };
  const store = await storeWith({ options: { queueDown: () => queue.down } });
  await store.archive();
  Object.assign(store.record()!, { state: "FAILED", failureCode });
  store.tick();
  const told = store.h.published.length;
  queue.down = true;
  await store.h.connect("IFOOD");
  return { state: store.record()!.state, told: store.h.published.length - told };
}

describe("a connection saved with the queue down", () => {
  it("leaves a refused removal as it failed: only one the connection caused is asked again", async () => {
    expect((await reconnected("REFUSED")).state).toBe("FAILED");
    expect((await reconnected("NOT_CONNECTED")).state).toBe("SENDING");
  });

  it("tells the open screens once more when a removal is asked again than when none is", async () => {
    const none = await reconnected("REFUSED");
    const one = await reconnected("NOT_CONNECTED");
    expect(one.told).toBe(none.told + 1);
  });
});
