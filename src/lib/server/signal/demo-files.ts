import { crc32, deflateSync } from 'node:zlib';

const width = 480;
const height = 300;

/** Sky, a sun and a hill. Drawn here, so no picture of unknown origin is needed. */
function colourAt(x: number, y: number): [number, number, number] {
  if (y > 230 - 45 * Math.sin((x / width) * Math.PI)) return [38, 74, 66];
  if (Math.hypot(x - 330, y - 150) < 38) return [255, 236, 170];
  const glow = y / height;
  return [90 + 160 * glow, 110 + 70 * glow, 160 - 40 * glow];
}

function pngChunk(type: string, content: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type), content]);
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(content.length);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function drawSunrise(): Buffer {
  const rows = Array.from({ length: height }, (_, y) => {
    const pixels = Array.from({ length: width }, (_, x) => colourAt(x, y));
    return Buffer.from([0, ...pixels.flat()]);
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // Eight bits per channel, red-green-blue.
  header.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

export const demoFiles = {
  'packing-list.txt': {
    contentType: 'text/plain',
    create: () => Buffer.from('Tent\nRain coat\nMap\nChocolate\n')
  },
  'sunrise.png': { contentType: 'image/png', create: drawSunrise }
};
