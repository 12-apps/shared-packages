import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";
import { scriptedHttp } from "./scripted-http";

/** One category as the fake merchant holds it. */
export interface FakeCategory {
  id: string;
  name: string;
}

const json = (status: number, body: unknown): MarketplaceHttpResponse => ({ status, body: JSON.stringify(body) });

const CATALOGS = [{ catalogId: "cg-default", context: ["DEFAULT"], status: "AVAILABLE" }];

const bodyOf = (request: MarketplaceHttpRequest) => JSON.parse(request.body ?? "{}") as { name?: string };

/** The category calls on one merchant's list: read, create, and change one in place. */
function categoryAnswer(request: MarketplaceHttpRequest, held: FakeCategory[], id: string | null): MarketplaceHttpResponse {
  if (request.method === "GET") return json(200, held);
  if (request.method === "POST") {
    const created = { id: `cat-created-${held.length + 1}`, name: bodyOf(request).name ?? "" };
    held.push(created);
    return json(201, created);
  }
  const category = held.find((entry) => entry.id === id);
  if (!category) return json(404, { message: "category not found" });
  category.name = bodyOf(request).name ?? category.name;
  return json(200, category);
}

/**
 * A stateful iFood for the category sync: each merchant's category list, which
 * a POST grows and a PATCH renames. `answer` speaks first: a refusal, a
 * timeout (a throw), or null to let the list answer. Items are always taken.
 */
export function fakeIfood(
  merchants: Record<string, FakeCategory[]>,
  answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse | null | Promise<MarketplaceHttpResponse | null> = () => null,
) {
  const http = scriptedHttp(async (request) => {
    if (request.url.endsWith("/token")) return json(200, { accessToken: "t" });
    const said = await answer(request);
    if (said) return said;
    const [, merchant, rest] = /\/merchants\/([^/]+)\/(.+)$/.exec(request.url) ?? [];
    if (merchant === undefined || rest === undefined) return json(404, {});
    if (rest === "catalogs") return json(200, CATALOGS);
    const category = /^catalogs\/cg-default\/categories(?:\/(.+))?$/.exec(rest);
    return category ? categoryAnswer(request, (merchants[merchant] ??= []), category[1] ?? null) : json(200, {});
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
