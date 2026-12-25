import {
  startAuthentication,
  startRegistration,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON
} from '@simplewebauthn/browser';
import { loadSodium } from './sodium.ts';

/**
 * The PRF extension lets a passkey compute a secret from a fixed input. The same
 * passkey always gives the same secret, and nothing else can compute it.
 */
const prfInput = new TextEncoder().encode('signal2web/unlock-history/v1');
const extensions = { prf: { eval: { first: prfInput } } };

interface PasskeyResult<Response> {
  /** Safe to send to the server. */
  readonly response: Response;
  /** Unlocks the private key; missing when the device has no PRF support. */
  readonly secret: Uint8Array | undefined;
}

export type NewPasskey = PasskeyResult<RegistrationResponseJSON>;
export type UsedPasskey = PasskeyResult<AuthenticationResponseJSON>;

/** Elsewhere is, for example, a phone or a security key. */
export type PasskeyPlace = 'this-device' | 'elsewhere';

/** Keeps browsers from asking for a security key when the user wants to use this device. */
export function chooseDevice(
  options: PublicKeyCredentialCreationOptionsJSON
): PublicKeyCredentialCreationOptionsJSON {
  const { authenticatorSelection } = options;
  return {
    ...options,
    authenticatorSelection: { ...authenticatorSelection, authenticatorAttachment: 'platform' },
    hints: ['client-device']
  };
}

export async function createPasskey(
  options: PublicKeyCredentialCreationOptionsJSON
): Promise<NewPasskey> {
  const optionsJSON = { ...options, extensions: { ...options.extensions, ...extensions } };
  const created = await startRegistration({ optionsJSON });
  const response = withoutExtensionResults(created);
  const { prf } = created.clientExtensionResults;
  if (prf?.results) return { response, secret: await deriveSecret(prf.results.first) };
  // Many devices support PRF but only reveal the secret when the passkey is used.
  const secret = prf?.enabled ? await readSecret(options.rp.id, created) : undefined;
  return { response, secret };
}

export async function askForPasskey(
  options: PublicKeyCredentialRequestOptionsJSON
): Promise<UsedPasskey> {
  const optionsJSON = { ...options, extensions: { ...options.extensions, ...extensions } };
  const used = await startAuthentication({ optionsJSON });
  const result = used.clientExtensionResults.prf?.results?.first;
  const secret = result && (await deriveSecret(result));
  return { response: withoutExtensionResults(used), secret };
}

/** The response is not sent anywhere, so a locally made challenge is fine. */
async function readSecret(
  rpId = '',
  { id, response }: RegistrationResponseJSON
): Promise<Uint8Array | undefined> {
  const challenge = 'bG9jYWwtdW5sb2NrLW9ubHk';
  // Tells the browser where the passkey is, so it does not ask for another device.
  const { transports } = response;
  const allowCredentials = [{ id, type: 'public-key' as const, ...(transports && { transports }) }];
  const options = { challenge, rpId, allowCredentials, userVerification: 'required' as const };
  return (await askForPasskey(options)).secret;
}

/** The extension results contain the unlock secret, which must never reach the server. */
function withoutExtensionResults<Response extends { clientExtensionResults: object }>(
  response: Response
): Response {
  return { ...response, clientExtensionResults: {} };
}

async function deriveSecret(prfOutput: ArrayBuffer | ArrayBufferView): Promise<Uint8Array> {
  const sodium = await loadSodium();
  const output = ArrayBuffer.isView(prfOutput)
    ? new Uint8Array(prfOutput.buffer, prfOutput.byteOffset, prfOutput.byteLength)
    : new Uint8Array(prfOutput);
  return sodium.crypto_kdf_derive_from_key(32, 1, 's2wpassk', output);
}
