import { crc32, deflateRawSync } from 'node:zlib';

interface ZipOptions {
  /** Writes sizes the way a file of more than 4 GB does. */
  readonly isLarge?: boolean;
  readonly comment?: string;
}

const elsewhere = 0xffffffff;

function numbers(...values: readonly (readonly [value: number, bytes: 2 | 4 | 8])[]): Buffer {
  return Buffer.concat(
    values.map(([value, bytes]) => {
      const buffer = Buffer.alloc(bytes);
      if (bytes === 8) buffer.writeBigUInt64LE(BigInt(value));
      else buffer.writeUIntLE(value, 0, bytes);
      return buffer;
    })
  );
}

/** What the header of the file and the list at the end have in common. */
function describeFile(content: Buffer, packed: Buffer, isLarge: boolean): Buffer {
  const method = packed === content ? 0 : 8;
  return Buffer.concat([
    // The version, a mark for names in UTF-8, the method, and the time.
    numbers([45, 2], [0x800, 2], [method, 2], [0, 4], [crc32(content), 4]),
    numbers([isLarge ? elsewhere : packed.length, 4], [isLarge ? elsewhere : content.length, 4])
  ]);
}

/** Takes the place of sizes that do not fit. The offset is only in the list at the end. */
function makeExtra(isLarge: boolean, ...values: number[]): Buffer {
  if (!isLarge) return Buffer.alloc(0);
  const content = values.map((value) => numbers([value, 8]));
  return Buffer.concat([numbers([1, 2], [values.length * 8, 2]), ...content]);
}

function makeEntry(name: string, content: Buffer, offset: number, isLarge: boolean) {
  const title = Buffer.from(name);
  // Like WhatsApp, which does not compress what is compressed already.
  const packed = /\.(txt|pdf)$/.test(name) ? deflateRawSync(content) : content;
  const facts = describeFile(content, packed, isLarge);
  const extra = makeExtra(isLarge, content.length, packed.length);
  const listedExtra = makeExtra(isLarge, content.length, packed.length, offset);
  const lengths = numbers([title.length, 2], [extra.length, 2]);
  const listedLengths = numbers([title.length, 2], [listedExtra.length, 2], [0, 2]);
  const place = numbers([0, 2], [0, 2], [0, 4], [isLarge ? elsewhere : offset, 4]);
  const start = numbers([0x02014b50, 4], [45, 2]);
  return {
    local: Buffer.concat([numbers([0x04034b50, 4]), facts, lengths, title, extra, packed]),
    listed: Buffer.concat([start, facts, listedLengths, place, title, listedExtra])
  };
}

function makeEnd(count: number, size: number, offset: number, comment: string): Buffer {
  const amounts = numbers([count, 2], [count, 2], [size, 4], [offset, 4]);
  const length = numbers([comment.length, 2]);
  return Buffer.concat([numbers([0x06054b50, 4], [0, 4]), amounts, length, Buffer.from(comment)]);
}

function makeLargeEnd(count: number, size: number, offset: number): Buffer {
  return Buffer.concat([
    numbers([0x06064b50, 4], [44, 8], [45, 2], [45, 2], [0, 4], [0, 4], [count, 8], [count, 8]),
    numbers([size, 8], [offset, 8]),
    numbers([0x07064b50, 4], [0, 4], [offset + size, 8], [1, 4])
  ]);
}

/** Makes a ZIP file with the given files. */
export function makeZip(
  files: Readonly<Record<string, string | Buffer>>,
  { isLarge = false, comment = '' }: ZipOptions = {}
): Buffer<ArrayBuffer> {
  let offset = 0;
  const entries = Object.entries(files).map(([name, content]) => {
    const entry = makeEntry(name, Buffer.from(content), offset, isLarge);
    offset += entry.local.length;
    return entry;
  });
  const list = Buffer.concat(entries.map(({ listed }) => listed));
  const count = entries.length;
  const content = [...entries.map(({ local }) => local), list];
  if (!isLarge) return Buffer.concat([...content, makeEnd(count, list.length, offset, comment)]);
  const end = makeEnd(count, elsewhere, elsewhere, comment);
  return Buffer.concat([...content, makeLargeEnd(count, list.length, offset), end]);
}
