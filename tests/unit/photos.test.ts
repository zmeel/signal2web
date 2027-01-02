import { randomBytes } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { openSealedBytes } from '../../src/lib/client/messages/open-sealed.ts';
import { Photos } from '../../src/lib/client/messages/photos.ts';
import { readSealedPhoto } from '../../src/lib/server/messaging/photos.ts';
import { RestGateway } from '../../src/lib/server/signal/rest/rest-gateway.ts';
import type { PhotoContent } from '../../src/lib/shared/messages.ts';
import { addLinkedUser, createTestApp } from './support/app.ts';
import { contact, hikers, joost, mira, own, startFakeApi } from './support/signal-service.ts';

const photo = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const withPhoto = { profile: { has_avatar: true } };

async function setUp(contacts: object[] = [contact(mira, 'Mira', withPhoto)]) {
  const { api, url } = await startFakeApi();
  const groups = [{ id: hikers, name: 'Hikers', blocked: false, member: true }];
  Object.assign(api, { accounts: [own], contacts, groups });
  for (const address of [mira.aci, joost.aci, hikers]) api.photos.set(address, photo);
  return { api, gateway: new RestGateway(url) };
}

test('reads the photo of a contact and of a group', async () => {
  const { api, gateway } = await setUp();
  for (const address of [mira.aci, hikers]) {
    expect(await gateway.readPhoto(own.aci, address)).toEqual(photo);
  }
  api.photos.clear();
  for (const address of [mira.aci, hikers]) {
    expect(await gateway.readPhoto(own.aci, address)).toBeUndefined();
  }
});

test('never asks for a photo that the account does not know of', async () => {
  const { api, gateway } = await setUp([contact(joost, 'Joost')]);
  // The service does have these photos, because of another account.
  for (const address of [joost.aci, mira.aci, 'group.b3RoZXI=']) {
    expect(await gateway.readPhoto(own.aci, address)).toBeUndefined();
  }
  expect(api.requests.filter(({ path }) => path.endsWith('/avatar'))).toEqual([]);
});

test('a failure is not the same as having no photo', async () => {
  const { api, gateway } = await setUp();
  api.answers.set(`/v1/contacts/${own.aci}/${mira.aci}`, [500, {}]);
  await expect(gateway.readPhoto(own.aci, mira.aci)).rejects.toThrow('unavailable');
  api.answers.set('/v1/groups', [500, {}]);
  await expect(gateway.readPhoto(own.aci, hikers)).rejects.toThrow('unavailable');
});

test('seals a photo for the user who asks for it', async () => {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  const bob = await addLinkedUser(context, 'Bob');
  context.signal.readPhoto = async (accountId) =>
    accountId === alice.accountId ? photo : undefined;
  const sealed = (await readSealedPhoto(context, alice.id, 'mira')) ?? new Uint8Array();
  const opened = await openSealedBytes<PhotoContent>(sealed, alice.keyPair);
  expect(opened.address).toBe('mira');
  expect(Buffer.from(opened.image, 'base64')).toEqual(Buffer.from(photo));
  await expect(openSealedBytes(sealed, bob.keyPair)).rejects.toThrow();
  expect(await readSealedPhoto(context, bob.id, 'mira')).toBeUndefined();
});

/** A browser whose server answers with the given photo. */
async function openInBrowser(image: Uint8Array, asked = 'mira') {
  const { context } = createTestApp();
  const alice = await addLinkedUser(context, 'Alice');
  context.signal.readPhoto = async () => image;
  const sealed = await readSealedPhoto(context, alice.id, 'mira');
  const answer = vi.fn(async () => new Response(Uint8Array.from(sealed ?? [])));
  vi.stubGlobal('fetch', answer);
  const photos = new Photos(alice.keyPair);
  return { photos, answer, result: photos.find(asked) };
}

test('the browser fetches a photo once, and forgets it at the end', async () => {
  const { photos, answer, result } = await openInBrowser(photo);
  const url = await result;
  expect(url).toMatch(/^blob:/);
  expect(await photos.find('mira')).toBe(url);
  expect(photos.findReady('mira')).toBe(url);
  expect(answer).toHaveBeenCalledTimes(1);
  photos.release();
  await expect(fetchBlob(url)).rejects.toThrow();
  vi.unstubAllGlobals();
});

async function fetchBlob(url = ''): Promise<void> {
  vi.unstubAllGlobals();
  await fetch(url);
}

test('the browser refuses what is not a picture', async () => {
  const { result } = await openInBrowser(randomBytes(4).fill(60));
  expect(await result).toBeUndefined();
  vi.unstubAllGlobals();
});

test('the browser does not show the photo of somebody else', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  const { result } = await openInBrowser(photo, 'joost');
  for (let attempt = 0; attempt < 4; attempt++) await vi.advanceTimersByTimeAsync(60_000);
  expect(await result).toBeUndefined();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
