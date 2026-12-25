import type { ErrorCode } from '#lib/server/request-error.ts';

/** "unexpected" is an answer that this app did not write, such as an error page of a proxy. */
export type ApiErrorCode = ErrorCode | 'unavailable' | 'unexpected' | 'push_unavailable';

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
  return request(path, init);
}

/** Sends a file as it is; the browser streams it, so its size does not matter much. */
export function uploadFile<Result>(path: string, file: Blob): Promise<Result> {
  const headers = { 'content-type': 'application/octet-stream' };
  return request(path, { method: 'POST', credentials: 'same-origin', headers, body: file });
}

async function request<Result>(path: string, init: RequestInit): Promise<Result> {
  const response = await fetch(path, init).catch(() => undefined);
  const result: unknown = await response?.json().catch(() => undefined);
  if (response?.ok) return result as Result;
  const { code = 'unexpected' } = (result ?? {}) as { code?: ErrorCode };
  throw new ApiError(response ? code : 'unavailable');
}
