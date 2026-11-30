/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-global-state-mutation --
   every `api`, `db`, `sends` and `contacts` is a LOCAL of its own case;
   `sends` RECORDS what the phone transport was handed. */
import { describe, expect, it } from 'vitest';

import type { ApiNotifications } from '../create-api-notifications';

import {
  clinicConsent,
  consentOf,
  deliveriesOf,
  lastCode,
  mountContract,
  mutableContacts,
  phoneTransport,
  U1_E164,
  type PhoneSend,
} from './consent-contract';
import { createMemoryDb, type MemoryDb } from './memory-db';

/**
 * FUT-5146 — a per-type consent exemption. `requireConsent` is per mount; a
 * generator's `consentExempt` lifts the confirmation requirement for ONE type
 * on the channels it names, honoured when the rows are created AND again
 * before every send. A STOP is never lifted.
 */

const AT = new Date('2026-11-30T12:00:00.000Z');
const NEEDS = {
  type: 'visit.reminder',
  category: 'orders',
  generate: (payload: { code: string }) => ({ title: 'Lembrete', body: `Visita ${payload.code}.` }),
};
const GUEST_NEEDS = {
  type: 'place.ready',
  category: 'orders',
  channels: ['SMS'] as const,
  generate: (payload: { code: string }) => ({ title: 'Vez', body: `Lugar ${payload.code}.` }),
};
const GUEST_EXEMPT = { ...GUEST_NEEDS, type: 'place.called', consentExempt: ['SMS'] as const };
const GUEST_PHONE = '(11) 91234-5678';
const GUEST_E164 = '+5511912345678';
const EXEMPT = {
  type: 'queue.called',
  category: 'orders',
  consentExempt: ['SMS'],
  generate: (payload: { code: string }) => ({ title: 'Chamada', body: `Vez ${payload.code}.` }),
};

function mount(db: MemoryDb, sends: PhoneSend[]) {
  const contacts = mutableContacts();
  const api = mountContract(db, {
    consent: clinicConsent(),
    requireConsent: ['SMS'],
    contacts,
    generators: [NEEDS as never, EXEMPT as never, GUEST_NEEDS as never, GUEST_EXEMPT as never],
    caps: { timeZone: 'America/Sao_Paulo', perRecipientDaily: () => 20, perTenantMonthly: () => 100 },
    scheduleDispatch: () => Promise.resolve(),
  });
  api.transports.register(phoneTransport('SMS', sends));
  return { api, contacts };
}

async function confirmSms(api: ApiNotifications, sends: PhoneSend[]): Promise<void> {
  await api.preferences.save('u1', { orders: { EMAIL: false, WEB_PUSH: false, SMS: true } });
  await consentOf(api).request('u1', 'SMS');
  expect((await consentOf(api).confirmCode('u1', 'SMS', lastCode(sends, 'SMS'))).status).toBe('CONFIRMED');
  sends.length = 0;
}

const emit = (api: ApiNotifications, type: string, code: string) =>
  api.notify({ type, recipient: { userId: 'u1' }, payload: { code } });

function changePhone(contacts: ReturnType<typeof mutableContacts>): void {
  const person = contacts.people.u1;
  if (!person) throw new Error('fixture');
  person.phone = '+5521911112222';
}

describe('consentExempt', () => {
  it('a non-exempt SMS created while CONFIRMED is not sent after the phone changes', async () => {
    const db = createMemoryDb();
    const sends: PhoneSend[] = [];
    const { api, contacts } = mount(db, sends);
    await confirmSms(api, sends);
    const { notificationId, channels } = await emit(api, 'visit.reminder', 'A');
    expect(channels).toContain('SMS');
    changePhone(contacts);
    await api.dispatchDeliveries(notificationId);
    expect(sends).toEqual([]);
    expect(deliveriesOf(db, notificationId)[0]?.status).toBe('DEAD');
  });

  it('a non-exempt SMS is not even created for an unconfirmed number', async () => {
    const sends: PhoneSend[] = [];
    const { api } = mount(createMemoryDb(), sends);
    await api.preferences.save('u1', { orders: { EMAIL: false, WEB_PUSH: false, SMS: true } });
    expect((await emit(api, 'visit.reminder', 'B')).channels).not.toContain('SMS');
  });

  it('an exempt type is created for, and sent to, an unconfirmed number', async () => {
    const db = createMemoryDb();
    const sends: PhoneSend[] = [];
    const { api } = mount(db, sends);
    await api.preferences.save('u1', { orders: { EMAIL: false, WEB_PUSH: false, SMS: true } });
    const { notificationId, channels } = await emit(api, 'queue.called', 'C');
    expect(channels).toContain('SMS');
    await api.dispatchDeliveries(notificationId);
    expect(sends.map((send) => [send.channel, send.phone])).toEqual([['SMS', '+5511987654321']]);
    expect(deliveriesOf(db, notificationId)[0]?.status).toBe('SENT');
  });

  it('an exempt SMS queued while confirmed still goes after the phone changes', async () => {
    const sends: PhoneSend[] = [];
    const { api, contacts } = mount(createMemoryDb(), sends);
    await confirmSms(api, sends);
    const { notificationId } = await emit(api, 'queue.called', 'D');
    changePhone(contacts);
    await api.dispatchDeliveries(notificationId);
    expect(sends.map((send) => send.phone)).toEqual(['+5521911112222']);
  });

  it('a STOP is honoured for an exempt type, at creation and before the send', async () => {
    const db = createMemoryDb();
    const sends: PhoneSend[] = [];
    const { api } = mount(db, sends);
    await api.preferences.save('u1', { orders: { EMAIL: false, WEB_PUSH: false, SMS: true } });
    const queued = await emit(api, 'queue.called', 'E');
    expect(queued.channels).toContain('SMS');
    await consentOf(api).request('u1', 'SMS');
    await consentOf(api).applyInbound({ channel: 'SMS', from: U1_E164, optOut: true, at: AT, externalId: 'stop-1' });
    sends.length = 0;
    await api.dispatchDeliveries(queued.notificationId);
    expect(sends).toEqual([]);
    expect(deliveriesOf(db, queued.notificationId)[0]?.status).toBe('DEAD');
    expect((await emit(api, 'queue.called', 'F')).channels).not.toContain('SMS');
  });
});

describe('consentExempt for a guest (notifyGuest)', () => {
  const tell = (api: ApiNotifications, type: string, options: { sync?: boolean } = { sync: true }) =>
    api.notifyGuest({ type, recipient: { phone: GUEST_PHONE, clientId: 'store-1' }, payload: { code: 'G' } }, options);

  it('an exempt type is created for and sent to a guest on a required channel', async () => {
    const sends: PhoneSend[] = [];
    const { api } = mount(createMemoryDb(), sends);
    expect((await tell(api, 'place.called')).channels).toEqual(['SMS']);
    expect(sends.map((send) => send.phone)).toEqual([GUEST_E164]);
  });

  it('a non-exempt type is not created for a guest on a required channel', async () => {
    const sends: PhoneSend[] = [];
    const { api } = mount(createMemoryDb(), sends);
    expect((await tell(api, 'place.ready')).channels).toEqual([]);
    expect(sends).toEqual([]);
  });

  it('a STOP blocks the exempt guest type at creation and before the send', async () => {
    const db = createMemoryDb();
    const sends: PhoneSend[] = [];
    const { api } = mount(db, sends);
    const queued = await tell(api, 'place.called', {});
    expect(queued.channels).toEqual(['SMS']);
    await consentOf(api).applyInbound({ channel: 'SMS', from: GUEST_E164, optOut: true, at: AT, externalId: 'stop-g' });
    await api.dispatchDeliveries(queued.notificationId);
    expect(sends).toEqual([]);
    expect(deliveriesOf(db, queued.notificationId)[0]?.status).toBe('DEAD');
    expect((await tell(api, 'place.called')).channels).toEqual([]);
  });
});
