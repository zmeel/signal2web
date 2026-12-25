import { ReadableStream } from 'node:stream/web';
import type { z } from 'zod';
import { minute, second } from '../../security/durations.ts';

export type ApiFailure = 'unavailable' | 'untrusted_identity' | 'missing' | 'refused';

/** The service's own explanation is left out: it can contain phone numbers. */
export class SignalApiError extends Error {
  readonly reason: ApiFailure;

  constructor(reason: ApiFailure) {
    super(reason);
    this.name = 'SignalApiError';
    this.reason = reason;
  }
}

export interface ApiRequest {
  readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Each part is escaped, so an identifier can never lead to another address. */
  readonly path: readonly string[];
  readonly query?: Record<string, string>;
  /** Large bodies are given in parts, which together have to form JSON. */
  readonly body?: object | AsyncIterable<Uint8Array>;
  readonly timeout?: number;
}

const defaultTimeout = 30 * second;
/** For messages with files, and for downloads. */
export const longTimeout = 5 * minute;

async function toError(response: Response): Promise<SignalApiError> {
  const explanation = await response.text();
  if (response.status >= 500) return new SignalApiError('unavailable');
  if (response.status === 404) return new SignalApiError('missing');
  return new SignalApiError(/untrusted/i.test(explanation) ? 'untrusted_identity' : 'refused');
}

function encodeBody(body: object | AsyncIterable<Uint8Array>): RequestInit {
  if (!(Symbol.asyncIterator in body)) return { body: JSON.stringify(body) };
  // The types of browsers and Node.js disagree about streams, though the objects are the same.
  const stream = ReadableStream.from(body) as unknown as BodyInit;
  // The standard requires this for bodies that are still being written.
  return { body: stream, duplex: 'half' } as RequestInit;
}

/** A small client for signal-cli-rest-api, which has no authentication of its own. */
export class ApiClient {
  readonly #baseUrl: string;

  constructor(baseUrl: string) {
    this.#baseUrl = baseUrl;
  }

  url(path: readonly string[], query: Record<string, string> = {}): URL {
    // These would lead to another address, even when escaped.
    if (path.some((part) => ['', '.', '..'].includes(part))) throw new SignalApiError('refused');
    const url = new URL(path.map(encodeURIComponent).join('/'), this.#baseUrl);
    url.search = new URLSearchParams(query).toString();
    return url;
  }

  async send({ method, path, query, body, timeout }: ApiRequest): Promise<Response> {
    const signal = AbortSignal.timeout(timeout ?? defaultTimeout);
    const headers = { 'content-type': 'application/json' };
    const content = body && { headers, ...encodeBody(body) };
    const request = fetch(this.url(path, query), { method, signal, ...content });
    const response = await request.catch(() => {
      throw new SignalApiError('unavailable');
    });
    if (!response.ok) throw await toError(response);
    return response;
  }

  async read<Result>(request: ApiRequest, schema: z.ZodType<Result>): Promise<Result> {
    const response = await this.send(request);
    return schema.parse(await response.json());
  }
}
