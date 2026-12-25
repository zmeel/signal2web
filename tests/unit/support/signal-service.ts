import { onTestFinished, vi } from 'vitest';
import type { IncomingEvent } from '../../../src/lib/server/signal/gateway.ts';
import { RestGateway } from '../../../src/lib/server/signal/rest/rest-gateway.ts';
import { FakeSignalApi } from '../../support/fake-signal-api.ts';

/** Numbers and identifiers that cannot belong to anyone. */
export const own = { number: '+15550100', aci: '00000000-0000-4000-8000-00000000000a' };
export const mira = { number: '+15550101', aci: '00000000-0000-4000-8000-00000000000b' };
export const joost = { number: '+15550102', aci: '00000000-0000-4000-8000-00000000000c' };
export const hikers = `group.${Buffer.from('aGlrZXJz').toString('base64')}`;

export function contact({ number, aci }: typeof own, name: string, changes = {}) {
  return { uuid: aci, number, name, username: '', blocked: false, ...changes };
}

export async function startFakeApi(): Promise<{ api: FakeSignalApi; url: string }> {
  const api = new FakeSignalApi();
  const url = await api.start();
  onTestFinished(() => api.stop());
  return { api, url };
}

/** Also until the names are loaded, which are not what most tests are about. */
async function untilConnected(api: FakeSignalApi): Promise<void> {
  await vi.waitFor(() => {
    // The second time is for people outside the contact list, and comes last.
    if (api.sent('/v1/contacts').length < 2) throw new Error('Not prepared yet');
    if (!api.isListening(own.number)) throw new Error('Not connected yet');
  });
}

const hikersGroup = { id: hikers, name: 'Weekend hikers', blocked: false, member: true };
const everyone = [contact(mira, 'Mira'), contact(joost, 'Joost')];

/** A gateway that receives for one account, and everything it passes on. */
export async function startReceiving({ contacts = everyone } = {}) {
  const { api, url } = await startFakeApi();
  Object.assign(api, { accounts: [own], contacts, groups: [hikersGroup] });
  const gateway = new RestGateway(url);
  const events: IncomingEvent[] = [];
  const stop = gateway.subscribe(own.aci, (event) => void events.push(event));
  onTestFinished(stop);
  await untilConnected(api);
  events.length = 0;
  const receive = async (envelope: object, extra?: object) => {
    const before = events.length;
    api.deliver(own.number, envelope, extra);
    await vi.waitFor(() => {
      if (events.length === before) throw new Error('Nothing received yet');
    });
    return events.slice(before);
  };
  return { api, gateway, events, receive, stop };
}

export function from({ number, aci }: typeof own, name: string, content: object): object {
  return { sourceUuid: aci, sourceNumber: number, sourceName: name, ...content };
}
