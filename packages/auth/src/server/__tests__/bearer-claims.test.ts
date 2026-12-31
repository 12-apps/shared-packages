// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createRequestSession, setBearerVerifier, type VerifiedBearerIdentity } from '../request-session';

const request = new Request('https://app.example.com/', { headers: { authorization: 'Bearer t' } });
const sessionFor = async (identity: VerifiedBearerIdentity | null) => {
  setBearerVerifier(async () => identity);
  return createRequestSession({ auth: vi.fn(async () => null), isSuperadmin: () => false })(request);
};

afterEach(() => setBearerVerifier(null));

describe('claims of a verified bearer', () => {
  it('arrive as session.claims, like the cookie session\'s', async () => {
    const session = await sessionFor({ email: 'agent@example.com', claims: { reach: 'new' } });
    expect(session?.claims).toEqual({ reach: 'new' });
  });

  it('are absent when the verifier gives none, and there is no session when it refuses', async () => {
    expect(await sessionFor({ email: 'agent@example.com' })).not.toHaveProperty('claims');
    expect(await sessionFor(null)).toBeNull();
  });

  it('are strings only, as a cookie session reads them', async () => {
    const session = await sessionFor({ email: 'agent@example.com', claims: { reach: 'new', nested: {} } as never });
    expect(session?.claims).toEqual({ reach: 'new' });
  });
});
