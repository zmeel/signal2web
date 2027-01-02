import { crc32, deflateSync } from 'node:zlib';

type Colour = readonly [red: number, green: number, blue: number];

interface Drawing {
  readonly width: number;
  readonly height: number;
  readonly colourAt: (x: number, y: number) => Colour;
}

/** Sky, a sun and a hill. Drawn here, so no picture of unknown origin is needed. */
const sunrise: Drawing = {
  width: 480,
  height: 300,
  colourAt(x, y) {
    if (y > 230 - 45 * Math.sin((x / 480) * Math.PI)) return [38, 74, 66];
    if (Math.hypot(x - 330, y - 150) < 38) return [255, 236, 170];
    const glow = y / 300;
    return [90 + 160 * glow, 110 + 70 * glow, 160 - 40 * glow];
  }
};

/** A face with hair and shoulders, without anybody in particular. */
function portrait(background: Colour, hair: Colour, shirt: Colour): Drawing {
  const colourAt = (x: number, y: number): Colour => {
    if (y > 50 && Math.hypot(x - 80, y - 74) < 36) return [240, 200, 170];
    if (Math.hypot(x - 80, y - 64) < 44) return hair;
    return Math.hypot(x - 80, y - 180) < 62 ? shirt : background;
  };
  return { width: 160, height: 160, colourAt };
}

function pngChunk(type: string, content: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type), content]);
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(content.length);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function draw({ width, height, colourAt }: Drawing): Buffer {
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
  'sunrise.png': { contentType: 'image/png', create: () => draw(sunrise) }
};

/** Some people have no photo, and then their initials are shown. */
export const demoPhotos: Readonly<Record<string, () => Buffer>> = {
  'demo-mira': () => draw(portrait([250, 205, 120], [92, 52, 36], [40, 110, 120])),
  'demo-joost': () => draw(portrait([150, 195, 225], [214, 168, 92], [70, 80, 130])),
  'demo-hikers': () => draw(sunrise)
};
