import { frame, metadata, type ExportedFile, type Frame } from './export-format.ts';

const supportedVersion = 1;

export type ExportProblem = 'not_an_export' | 'several_exports' | 'newer_version';

export class ExportError extends Error {
  override readonly name = 'ExportError';
  readonly problem: ExportProblem;

  constructor(problem: ExportProblem) {
    super(problem);
    this.problem = problem;
  }
}

/** The path below the chosen folder. Not every way of choosing files fills it in. */
function pathOf(file: File): string {
  return `/${file.webkitRelativePath || file.name}`;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Reads bit by bit, because an export can be larger than the memory of the browser. */
export async function* readLines(file: Blob): AsyncGenerator<string> {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const lines = (rest + part.value).split('\n');
    rest = lines.pop() ?? '';
    yield* lines;
  }
  if (rest) yield rest;
}

/** A folder that Signal made with "Export chat history". Nothing in it is encrypted. */
export class SignalExport {
  readonly #main: File;
  /** By the start of their name, which is a fingerprint of the content. */
  readonly #files: ReadonlyMap<string, File>;

  private constructor(main: File, files: ReadonlyMap<string, File>) {
    this.#main = main;
    this.#files = files;
  }

  static async open(chosen: readonly File[]): Promise<SignalExport> {
    const mains = chosen.filter((file) => pathOf(file).endsWith('/main.jsonl'));
    const [main] = mains;
    if (!main) throw new ExportError('not_an_export');
    if (mains.length > 1) throw new ExportError('several_exports');
    const details = chosen.find((file) => pathOf(file).endsWith('/metadata.json'));
    const { data } = metadata.safeParse(parse((await details?.text()) ?? ''));
    if (!data) throw new ExportError('not_an_export');
    if (data.version > supportedVersion) throw new ExportError('newer_version');
    const files = chosen.filter((file) => pathOf(file).includes('/files/'));
    const byHash = files.map((file) => [file.name.split('.')[0] ?? '', file] as const);
    return new SignalExport(main, new Map(byHash));
  }

  /** Skips lines that this app does not understand, such as those of future versions. */
  async *frames(): AsyncGenerator<Frame> {
    for await (const line of readLines(this.#main)) {
      const { data } = frame.safeParse(parse(line));
      if (data) yield data;
    }
  }

  /** Files are missing if Signal had not downloaded them, or exported without media. */
  find({ locatorInfo }: ExportedFile): File | undefined {
    const { plaintextHash } = locatorInfo ?? {};
    return plaintextHash ? this.#files.get(toHex(plaintextHash)) : undefined;
  }
}

export function toHex(base64: string): string {
  return Uint8Array.fromBase64(base64).toHex();
}
