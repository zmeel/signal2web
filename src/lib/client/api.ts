import type { ErrorCode } from '#lib/server/request-error.ts';

export type ApiErrorCode = ErrorCode | 'unavailable';

export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode) {
    super(code);
    this.code = code;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function callApi<Result = unknown>(
  method: Method,
  path: string,
  body?: unknown
): Promise<Result> {
  const init: RequestInit = { method, credentials: 'same-origin', cache: 'no-store' };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }
  const response = await fetch(path, init).catch(() => undefined);
  const result: unknown = await response?.json().catch(() => undefined);
  if (response?.ok) return result as Result;
  throw new ApiError((result as { code?: ErrorCode } | undefined)?.code ?? 'unavailable');
}
