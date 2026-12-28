/**
 * `@12-apps/payments-frontend/hosted-return` on a phone (FUT-7155).
 *
 * The same names as the web entry, and the same rule: only `./hosted-page`
 * differs, which Metro resolves to its `.native` file. The names are listed
 * here rather than re-exported from the web index (ADR 0459).
 *
 * Two names are native only, because on the web the browser itself provides
 * them. `hostedOrderStorage` is the phone's `sessionStorage`: a host reads its
 * parked order there under `HOSTED_ORDER_STORAGE_KEY`. `setHostedReturnUrl` is
 * the phone's `window.location`: the host passes the deep link that opened the
 * checkout.
 *
 * Both come from the `./hosted-page` the rule itself reads, never from the
 * `.native` file by name. A react-native-web bundle that forces the
 * `react-native` condition gets the plain file from Metro: there the store is
 * the page's `sessionStorage`, and the address answers until a link is passed.
 */
export {
  HOSTED_ORDER_STORAGE_KEY,
  hostedCheckoutReturnPending,
} from '../components/checkout/hosted-return';
export { hostedOrderStorage, setHostedReturnUrl } from '../components/checkout/hosted-page';
export type { HostedOrderStorage } from '../components/checkout/hosted-order-storage';
export {
  basketSignature,
  type CheckoutBasketIdentity,
  type CheckoutBasketLine,
} from '../components/checkout/basket';
