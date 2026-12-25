import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  type WebAuthnCredential
} from '@simplewebauthn/server';
import type { Challenges } from '../security/challenges.ts';

const authenticationPurpose = 'authentication';

/** Creates and verifies passkey ceremonies for exactly one origin. */
export class WebAuthn {
  readonly #origin: string;
  readonly #relyingPartyId: string;
  readonly #challenges: Challenges;

  constructor(origin: string, challenges: Challenges) {
    this.#origin = origin;
    this.#relyingPartyId = new URL(origin).hostname;
    this.#challenges = challenges;
  }

  async registrationOptions(
    user: { id: string; name: string },
    purpose: string,
    existingIds: string[] = []
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const options = await generateRegistrationOptions({
      rpName: 'Signal2Web',
      rpID: this.#relyingPartyId,
      userID: new Uint8Array(Buffer.from(user.id, 'base64url')),
      userName: user.name,
      userDisplayName: user.name,
      attestationType: 'none',
      excludeCredentials: existingIds.map((id) => ({ id })),
      // A discoverable passkey means nobody has to type, or can probe, a user name.
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
    });
    this.#challenges.issue(options.challenge, purpose);
    return options;
  }

  /** Returns undefined for any response that is not valid. */
  async verifyRegistration(
    response: RegistrationResponseJSON,
    purpose: string
  ): Promise<WebAuthnCredential | undefined> {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: (challenge) => this.#challenges.consume(challenge, purpose),
      expectedOrigin: this.#origin,
      expectedRPID: this.#relyingPartyId,
      requireUserVerification: true
    }).catch(() => undefined);
    return result?.registrationInfo?.credential;
  }

  async authenticationOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const options = await generateAuthenticationOptions({
      rpID: this.#relyingPartyId,
      userVerification: 'required'
    });
    this.#challenges.issue(options.challenge, authenticationPurpose);
    return options;
  }

  /** Returns the passkey's new use counter, or undefined when the response is not valid. */
  async verifyAuthentication(
    response: AuthenticationResponseJSON,
    credential: WebAuthnCredential
  ): Promise<number | undefined> {
    const result = await verifyAuthenticationResponse({
      response,
      credential,
      expectedChallenge: (challenge) => this.#challenges.consume(challenge, authenticationPurpose),
      expectedOrigin: this.#origin,
      expectedRPID: this.#relyingPartyId,
      requireUserVerification: true
    }).catch(() => undefined);
    return result?.verified ? result.authenticationInfo.newCounter : undefined;
  }
}
