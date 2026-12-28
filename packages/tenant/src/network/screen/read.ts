/**
 * The one read of the network's tree, shared by the network screen and the
 * switcher: the host's `readTree`, its refusals made words, and a call that
 * threw reported to the host before it reads as a lost connection.
 */
import type { TenantNetworkClient, TenantNetworkTreePlace } from '../client-types';
import type { TenantNetworkCopy } from './copy';
import { refusalText } from './refusal-text';

export type TenantNetworkReadOutcome =
  | { readonly state: 'ready'; readonly places: readonly TenantNetworkTreePlace[]; readonly truncated: boolean }
  /** The caller may not read the network (a 403): to the switcher, a person with no network. */
  | { readonly state: 'forbidden' }
  | { readonly state: 'failed'; readonly message: string };

export async function readNetworkTree(
  input: {
    readonly client: TenantNetworkClient;
    readonly copy: TenantNetworkCopy;
    readonly onError: (error: unknown, context: string) => void;
  },
  context: string,
): Promise<TenantNetworkReadOutcome> {
  const { client, copy } = input;
  try {
    const answer = await client.readTree();
    if (answer.ok) return { state: 'ready', places: answer.data.places, truncated: answer.data.truncated };
    if (answer.status === 403) return { state: 'forbidden' };
    return { state: 'failed', message: answer.status >= 500 ? copy.readFailed : refusalText(copy, answer) };
  } catch (error) {
    input.onError(error, context);
    return { state: 'failed', message: copy.refusals.lost };
  }
}
