import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";
import { MARKETPLACE_AFTER_LINK_JOB, type AfterLinkJobPayload } from "../core/after-link";
import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem } from "../core/catalogue-port";
import type { CategoryRemovalJobPayload } from "../core/category-removal-port";
import type { CategorySyncJobPayload } from "../core/category-sync";
import type { HostCategory } from "../core/category-sync-port";
import { BURGER, MERCHANT, mount, type Answer } from "./category-sync-fixture";
import type { FakeCategory } from "./fake-ifood-categories";
import { TENANT, type createHarness } from "./harness";

/** A store whose category leaves its menu, on an iFood that keeps items and deletes a category with its items, with the queue running on the test's clock. */

interface FakeItem {
  id: string;
  categoryId: string;
  status: string;
  externalCode?: string;
}

const json = (status: number, body: unknown): MarketplaceHttpResponse => ({ status, body: JSON.stringify(body) });
/** iFood's whole answer for a category's items, as measured. */
export const listOf = (categoryId: string, items: FakeItem[]) => ({
  categoryId,
  items: items.map((item) => ({ ...item, productId: `product-of-${item.id}` })),
  products: items.map(({ id }) => ({ id: `product-of-${id}`, name: `Name of ${id}` })),
  optionGroups: [],
  options: [],
});
const LIST = /\/categories\/([^/]+)\/items$/;
const ONE = /\/categories\/([^/]+)$/;
/** The only path iFood deletes a category at. */
const AT_MERCHANT = /\/merchants\/[^/]+\/categories\/[^/]+$/;

/** A merchant's side of iFood: its categories, its items, and the calls it got. */
interface Shop {
  held: FakeCategory[];
  onIfood: FakeItem[];
  calls: string[];
}
const merchantOf = ({ url }: MarketplaceHttpRequest) => /\/merchants\/([^/]+)\//.exec(url)?.[1] ?? MERCHANT;

/** What leaves the engine for iFood that this suite is about, in order. */
const callOf = ({ method, url, body }: MarketplaceHttpRequest): string | null => {
  const id = ONE.exec(url)?.[1];
  if (method === "DELETE") return `delete ${id}`;
  if (method === "PATCH" && id) return `change ${id}`;
  if (method === "PUT") return `item into ${(JSON.parse(body ?? "{}") as { item: FakeItem }).item.categoryId}`;
  return null;
};

function itemCall({ method, url, body }: MarketplaceHttpRequest, items: FakeItem[]): MarketplaceHttpResponse | null {
  const sent = JSON.parse(body ?? "{}") as { item?: FakeItem; itemId?: string; status?: string };
  if (method === "PUT" && sent.item) {
    const { id, categoryId, externalCode } = sent.item;
    const known = items.find((item) => item.id === id);
    if (known) Object.assign(known, { categoryId, status: "AVAILABLE" });
    else items.push({ id, categoryId, externalCode, status: "AVAILABLE" });
    return json(200, {});
  }
  if (method === "PATCH" && url.endsWith("/items/status")) {
    Object.assign(items.find(({ id }) => id === sent.itemId) ?? {}, { status: sent.status });
    return json(200, {});
  }
  return null;
}

function categoryCall({ method, url, body }: MarketplaceHttpRequest, held: FakeCategory[], items: FakeItem[]): MarketplaceHttpResponse | null {
  const listed = LIST.exec(url)?.[1];
  if (listed) {
    if (!held.some(({ id }) => id === listed)) return json(404, { error: { code: "NotFound", message: `Category was not found by owner m: [${listed}]` } });
    return json(200, listOf(listed, items.filter(({ categoryId }) => categoryId === listed)));
  }
  if (method === "POST" && url.endsWith("/categories")) {
    // An id of its own even after a delete.
    const created = { id: `cat-${JSON.parse(body ?? "{}").name}${held.some(({ id }) => id === "cat-1") ? "" : "-new"}`, name: String(JSON.parse(body ?? "{}").name) };
    held.push(created);
    return json(201, created);
  }
  const at = held.findIndex(({ id }) => id === ONE.exec(url)?.[1]);
  if (method !== "DELETE") return null;
  if (!AT_MERCHANT.test(url)) return json(404, { message: "no Route matched with those values" });
  if (at < 0) return json(404, { message: "category not found" });
  const [{ id: gone }] = held.splice(at, 1) as [FakeCategory];
  items.splice(0, items.length, ...items.filter(({ categoryId }) => categoryId !== gone));
  return json(200, {});
}

type Job = CatalogueJobPayload | CategorySyncJobPayload | CategoryRemovalJobPayload;
interface Queued {
  payload: Job;
  at: number;
  attempt: number;
}

const MINUTE = 60_000;

interface StoreInput {
  products?: string[];
  answer?: Answer;
  options?: Parameters<typeof createHarness>[0];
}

/** One store with `products` published in "Burgers" (`hc-1`, iFood's `cat-1`), a minute ago. */
export async function storeWith({ products = ["p-1"], answer, options }: StoreInput = {}) {
  const host: HostCategory[] = [{ id: "hc-1", name: "Burgers" }];
  const held: FakeCategory[] = [{ id: "cat-1", name: "Burgers" }];
  const onIfood: FakeItem[] = [];
  const sold: Record<string, CatalogueItem> = Object.fromEntries(products.map((id) => [id, { ...BURGER }]));
  const calls: string[] = [];
  /** Speaks before iFood, when set: a refusal, a throw, or a step taken while the call is on its way. */
  const hook: { answer: Answer | null } = { answer: answer ?? null };
  const shops: Record<string, Shop> = { [MERCHANT]: { held, onIfood, calls } };
  const { h, during, ifood } = await mount({
    host,
    held,
    items: sold,
    answer: async (request) => {
      const shop = shops[merchantOf(request)]!;
      const call = callOf(request);
      if (call) shop.calls.push(call);
      return (await hook.answer?.(request)) ?? itemCall(request, shop.onIfood) ?? categoryCall(request, shop.held, shop.onIfood);
    },
    options: { categoryRemoval: true, selectedColumnsOnly: true, dedupeQueue: true, ...options },
  });

  const clock = { at: h.clock.at.getTime() };
  const queue: Queued[] = [];
  const taken = { jobs: h.enqueued.length, links: 0 };
  const tick = (ms = MINUTE) => {
    clock.at = Math.max(clock.at, h.clock.at.getTime()) + ms;
    h.setNow(new Date(clock.at));
  };
  const take = () => {
    for (const { payload, delayMs } of h.enqueued.slice(taken.jobs)) queue.push({ payload: payload as unknown as Job, at: h.clock.at.getTime() + (delayMs ?? 0), attempt: 1 });
    taken.jobs = h.enqueued.length;
  };
  const runJob = ({ payload, attempt }: Queued) => {
    const tries = { attempt, maxAttempts: 3 };
    if ("removalId" in payload) return h.engine.runCategoryRemoval(payload, tries);
    return "publicationId" in payload ? h.engine.runCatalogue(payload, tries) : h.engine.runCategorySync(payload, tries);
  };
  /** Run the next job when it is due, with the queue's own retry. False when none is left. */
  const step = async (): Promise<boolean> => {
    take();
    queue.sort((a, b) => a.at - b.at);
    const job = queue.shift();
    if (!job) return false;
    if (job.at > h.clock.at.getTime()) h.setNow(new Date(job.at));
    try {
      await runJob(job);
    } catch {
      if (job.attempt < 3) queue.push({ ...job, at: h.clock.at.getTime() + 10_000 * 2 ** (job.attempt - 1), attempt: job.attempt + 1 });
    }
    return true;
  };
  /** Run the queue, waits and retries included, until it is empty or `until` holds. One that feeds itself fails the test. */
  const settle = async (until: () => boolean = () => false, left = 500): Promise<void> => {
    if (until() || !(await step())) return;
    if (left === 0) throw new Error("the queue does not end");
    await settle(until, left - 1);
  };

  /** Run the after-link jobs queued since the last call, and say how many. */
  const afterLink = async (): Promise<number> => {
    const jobs = h.queued.filter(({ name }) => name === MARKETPLACE_AFTER_LINK_JOB).slice(taken.links);
    taken.links += jobs.length;
    for (const { payload } of jobs) await h.engine.runAfterLink(payload as unknown as AfterLinkJobPayload, { attempt: 1, maxAttempts: 6 });
    return jobs.length;
  };

  for (const productId of products) await h.engine.publish({ clientId: TENANT, provider: "IFOOD", productId });
  await settle();
  tick();
  calls.length = 0;
  await afterLink();

  /** The removal as recorded, and the queue run until its category was found empty. */
  const record = () => h.memory.tables.marketplaceCatalogueCategoryRemoval.rows[0];
  const foundEmpty = () => settle(() => Boolean(record()?.emptySince));

  const input = { clientId: TENANT, hostCategoryId: "hc-1" };
  /** What the host does on an archive: the category leaves its list, its products go to "Outros". */
  const leave = () => {
    host.splice(0, host.length, ...host.filter(({ id }) => id !== "hc-1"));
    for (const item of Object.values(sold)) if (item.hostCategoryId === "hc-1") Object.assign(item, { hostCategoryId: null, categoryName: "Outros" });
  };
  const archive = async () => {
    leave();
    return h.engine.removeCategory(input);
  };
  const restore = async () => {
    host.push({ id: "hc-1", name: "Burgers" });
    for (const item of Object.values(sold)) Object.assign(item, { hostCategoryId: "hc-1", categoryName: "Burgers" });
    return h.engine.restoreCategory(input);
  };
  /** Another store, or another connection of this one, with `productId` published in its own "Burgers", which has the SAME marketplace id. */
  const another = async ({ clientId, provider, productId }: { clientId: string; provider: string; productId: string }): Promise<Shop> => {
    const externalMerchantId = `merchant-${clientId}-${provider}`;
    const shop: Shop = { held: [{ id: "cat-1", name: "Burgers" }], onIfood: [], calls: [] };
    shops[externalMerchantId] = shop;
    ifood.merchants[externalMerchantId] = shop.held;
    await h.engine.saveIntegration({ clientId, provider, enabled: true, externalMerchantId, autoAccept: false, credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null } });
    await h.engine.publish({ clientId, provider, productId });
    await settle();
    tick();
    shop.calls.length = 0;
    return shop;
  };
  /** Products by the category they are in on iFood, with their status. */
  const menu = (shop: Pick<Shop, "held" | "onIfood"> = { held, onIfood }) =>
    Object.fromEntries(shop.held.map(({ id, name }) => [name, shop.onIfood.filter(({ categoryId }) => categoryId === id).map(({ status }) => status)]));
  const view = async () => (await h.engine.categoryRemovals(TENANT))[0];
  const rows = h.memory.tables.marketplaceCatalogueCategory.rows;
  return { h, host, held, onIfood, sold, calls, hook, during, tick, settle, step, afterLink, archive, leave, restore, another, menu, view, rows, input, record, foundEmpty };
}
export type Store = Awaited<ReturnType<typeof storeWith>>;
