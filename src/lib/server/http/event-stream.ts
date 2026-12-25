import type { LiveMessage } from '../../shared/messages.ts';
import { isSessionActive, type Session } from '../accounts/sessions.ts';
import type { AppContext } from '../app-context.ts';
import type { Database } from '../storage/database.ts';

/** Proxies drop connections that stay silent for too long. */
const heartbeatInterval = 20_000;
/** A page that is this far behind has stopped reading; it reloads when it returns. */
const maximumBacklog = 500;

/**
 * Sends new messages to one open page. The session is checked again before every
 * message, so ending it cuts off a page that is already open.
 */
class EventConnection {
  readonly #database: Database;
  readonly #sessionId: string;
  readonly #controller: ReadableStreamDefaultController<string>;
  readonly #heartbeat = setInterval(() => this.#write(':\n\n'), heartbeatInterval);
  readonly #unsubscribe: () => void;

  constructor(
    { database, liveUpdates }: AppContext,
    session: Session,
    controller: ReadableStreamDefaultController<string>
  ) {
    this.#database = database;
    this.#sessionId = session.id;
    this.#controller = controller;
    const send = (update: LiveMessage) => this.#write(`data: ${JSON.stringify(update)}\n\n`);
    this.#unsubscribe = liveUpdates.subscribe(session.user.id, { send, close: () => this.close() });
    // Something has to be sent before the browser considers the connection open.
    this.#write(':\n\n');
  }

  stop(): void {
    clearInterval(this.#heartbeat);
    this.#unsubscribe();
  }

  close(): void {
    this.stop();
    this.#controller.close();
  }

  #write(text: string): void {
    const isBehind = (this.#controller.desiredSize ?? 0) < -maximumBacklog;
    if (isBehind || !isSessionActive(this.#database, this.#sessionId)) this.close();
    else this.#controller.enqueue(text);
  }
}

export function openEventStream(context: AppContext, session: Session): Response {
  let connection: EventConnection | undefined;
  const stream = new ReadableStream<string>({
    start(controller) {
      connection = new EventConnection(context, session, controller);
    },
    cancel: () => connection?.stop()
  });
  const headers = { 'content-type': 'text/event-stream' };
  return new Response(stream.pipeThrough(new TextEncoderStream()), { headers });
}
