/** Why linking a Signal account did not work. */
export type LinkingFailure =
  /** Nobody scanned the QR code, or the confirmation code was not entered in time. */
  | 'expired'
  /** Signal, or the service that connects to it, cannot be reached. */
  | 'unavailable'
  | 'wrong_code'
  /** Linking again only works with the same Signal account. */
  | 'other_account';

export type LinkingStatus =
  | { readonly state: 'idle' }
  /** The QR code can be scanned until the given time. */
  | { readonly state: 'waiting'; readonly uri: string; readonly expiresAt: number }
  | { readonly state: 'confirming' }
  | { readonly state: 'failed'; readonly reason: LinkingFailure };

export interface AccountStatus {
  readonly isLinked: boolean;
  /** The linked account is an invented one. */
  readonly isDemo: boolean;
  /** The messages are still here, but the device is no longer linked to the phone. */
  readonly isMissing: boolean;
  /** This server works with invented accounts only. */
  readonly isDemoServer: boolean;
}

export const confirmationCodeLength = 6;
