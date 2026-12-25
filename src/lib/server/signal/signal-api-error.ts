export type ApiFailure = 'unavailable' | 'timeout' | 'untrusted_identity' | 'missing' | 'refused';

/** The service's own explanation is left out: it can contain phone numbers. */
export class SignalApiError extends Error {
  readonly reason: ApiFailure;

  constructor(reason: ApiFailure) {
    super(reason);
    this.name = 'SignalApiError';
    this.reason = reason;
  }
}
