import { useState } from "react";

/** Keep the explicitly opened basket through URL cleanup and ordinary rerenders. */
export function useLatchedBasketReference(reference: string | null): string | null {
  const [opened] = useState(reference);
  return opened;
}

type PrivateBasketResult<Basket> =
  | { kind: "ordinary" }
  | { kind: "pending" }
  | { kind: "refused" }
  | { kind: "selected"; basket: Basket };

/** Once a private basket was requested, a refusal cannot select the ordinary cart. */
export function resolvePrivateBasket<Basket>(
  reference: string | null,
  { data, isPending }: { data: Basket | null | undefined; isPending: boolean },
): PrivateBasketResult<Basket> {
  if (reference === null) return { kind: "ordinary" };
  if (data != null) return { kind: "selected", basket: data };
  return isPending ? { kind: "pending" } : { kind: "refused" };
}
