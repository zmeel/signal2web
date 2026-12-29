const statusByCode = {
  invalid_request: 400,
  sign_in_required: 401,
  sign_in_failed: 401,
  recent_sign_in_required: 403,
  forbidden: 403,
  invite_invalid: 404,
  recovery_failed: 401,
  not_found: 404,
  name_taken: 409,
  name_mixes_alphabets: 400,
  last_passkey: 409,
  own_account: 409,
  already_linked: 409,
  linking_busy: 409,
  linking_too_often: 429,
  not_linked: 409,
  wrong_code: 400,
  wrong_pin: 400,
  pin_blocked: 409,
  identity_changed: 409,
  too_late: 409,
  too_large: 413,
  // Not in the range from 500: some proxies replace such answers with a page of their own.
  storage_full: 409,
  send_failed: 424,
  signal_unavailable: 424,
  push_refused: 424,
  too_many_requests: 429
} as const;

export type ErrorCode = keyof typeof statusByCode;

/** An expected refusal. The code is safe to show to the client. */
export class RequestError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(code);
    this.name = 'RequestError';
    this.code = code;
  }

  get status(): number {
    return statusByCode[this.code];
  }
}
