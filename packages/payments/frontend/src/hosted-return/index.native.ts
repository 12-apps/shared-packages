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
 * Both belong to an android or ios bundle. A react-native-web bundle that
 * forces the `react-native` condition still runs in a page, and Metro takes the
 * plain `./hosted-page` there: the rule then reads that page's own
 * `sessionStorage` and address, not these two.
 */
export {
  HOSTED_ORDER_STORAGE_KEY,
  hostedCheckoutReturnPending,
} from '../components/checkout/hosted-return';
export { hostedOrderStorage, setHostedReturnUrl } from '../components/checkout/hosted-page.native';
export type { HostedOrderStorage } from '../components/checkout/hosted-page';
export {
  basketSignature,
  type CheckoutBasketIdentity,
  type CheckoutBasketLine,
} from '../components/checkout/basket';
