import type { BrowserContext, Page } from '@playwright/test';

export interface AuthenticatorSettings {
  /** Whether its passkeys can unlock messages. */
  readonly hasPrf?: boolean;
  readonly transport?: 'internal' | 'usb';
}

/** Gives the page a virtual passkey device that approves every request. */
export async function addAuthenticator(
  page: Page,
  { hasPrf = true, transport = 'internal' }: AuthenticatorSettings = {}
): Promise<void> {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      hasPrf
    }
  });
}

/** Every test is a different visitor, so tests cannot use up each other's rate limits. */
export async function pretendToBeNewVisitor(context: BrowserContext): Promise<void> {
  const part = () => Math.floor(Math.random() * 250) + 1;
  const address = `10.${part()}.${part()}.${part()}`;
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': address });
}
