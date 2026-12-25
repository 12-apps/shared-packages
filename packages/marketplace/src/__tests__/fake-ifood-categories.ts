import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";
import { scriptedHttp } from "./scripted-http";

/** One category as the fake merchant holds it. */
export interface FakeCategory {
  id: string;
  name: string;
  /** Its place in the list, as iFood holds it; a merchant that states none here answers none. */
  index?: number;
}

const json = (status: number, body: unknown): MarketplaceHttpResponse => ({ status, body: JSON.stringify(body) });

const CATALOGS = [{ catalogId: "cg-default", context: ["DEFAULT"], status: "AVAILABLE" }];

const bodyOf = (request: MarketplaceHttpRequest) => JSON.parse(request.body ?? "{}") as { name?: string; index?: number };

/** How long a write takes to show in the category list, as iFood's does (measured: up to about 1.4 s). */
export interface ListLag {
  ms: number;
  now: () => number;
}

/** The list as a read sees it: as it was `ms` ago, before the writes not yet shown. */
function laggedList({ ms, now }: ListLag) {
  const written = new WeakMap<FakeCategory[], { at: number; before: FakeCategory[] }[]>();
  return {
    read: (held: FakeCategory[]) => written.get(held)?.find(({ at }) => now() - at < ms)?.before ?? held,
    writing: (held: FakeCategory[]) => {
      written.set(held, [...(written.get(held) ?? []), { at: now(), before: structuredClone(held) }]);
    },
  };
}

/** The category writes on one merchant's list: create, and change one in place. */
function categoryAnswer(request: MarketplaceHttpRequest, held: FakeCategory[], id: string | null): MarketplaceHttpResponse {
  if (request.method === "POST") {
    const taken = held.flatMap(({ index }) => (index === undefined ? [] : [index]));
    // MEASURED: a new category takes the next index by itself.
    const next = taken.length > 0 ? { index: Math.max(...taken) + 1 } : {};
    const created = { id: `cat-created-${held.length + 1}`, name: bodyOf(request).name ?? "", ...next };
    held.push(created);
    return json(201, created);
  }
  const category = held.find((entry) => entry.id === id);
  if (!category) return json(404, { message: "category not found" });
  const change = bodyOf(request);
  category.name = change.name ?? category.name;
  // MEASURED: iFood makes no room, so two categories may hold one index.
  if (change.index !== undefined) category.index = change.index;
  return json(200, category);
}

/**
 * A stateful iFood for the category sync: each merchant's category list, which
 * a POST grows and a PATCH renames or moves. `answer` speaks first: a refusal, a
 * timeout (a throw), or null to let the list answer. Items are always taken.
 */
export function fakeIfood(
  merchants: Record<string, FakeCategory[]>,
  answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse | null | Promise<MarketplaceHttpResponse | null> = () => null,
  lag?: ListLag,
) {
  const lagged = lag ? laggedList(lag) : null;
  const http = scriptedHttp(async (request) => {
    if (request.url.endsWith("/token")) return json(200, { accessToken: "t" });
    const said = await answer(request);
    if (said) return said;
    const [, merchant, rest] = /\/merchants\/([^/]+)\/(.+)$/.exec(request.url) ?? [];
    if (merchant === undefined || rest === undefined) return json(404, {});
    if (rest === "catalogs") return json(200, CATALOGS);
    const category = /^catalogs\/cg-default\/categories(?:\/(.+))?$/.exec(rest);
    if (!category) return json(200, {});
    const held = (merchants[merchant] ??= []);
    if (request.method === "GET") return json(200, lagged?.read(held) ?? held);
    lagged?.writing(held);
    return categoryAnswer(request, held, category[1] ?? null);
  });
  const named = (method: string) =>
    http.requests
      .filter((request) => request.method === method && request.url.includes("/categories"))
      .map((request) => ({ url: request.url.replace(/^.*\/merchants\//, ""), body: bodyOf(request) }));
  return {
    http,
    merchants,
    /** The categories changed in place so far: which, and with what body. */
    patches: () => named("PATCH"),
    /** The categories created so far. */
    posts: () => named("POST"),
  };
}
