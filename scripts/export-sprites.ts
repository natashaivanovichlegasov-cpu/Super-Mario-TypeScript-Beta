/**
 * Exports every game sprite in SpriteAtlas as individual lossless RGBA PNG image files
 * under src/game/spriteAssets/<category>/<spriteKey>.png, plus a packed spritesheet.png
 * and manifest.json index.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// --- Pure Software Canvas2D Implementation (exact pixel rasterizer for SpriteAtlas) ---

interface TransformState {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}

interface ArcDef {
  cx: number;
  cy: number;
  r: number;
  startAngle: number;
  endAngle: number;
  anticlockwise: boolean;
}

function parseCssColor(color: string): [number, number, number, number] {
  const c = (color || '').trim().toLowerCase();
  if (!c || c === 'transparent') return [0, 0, 0, 0];
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        255,
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        255,
      ];
    }
    if (hex.length === 8) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        parseInt(hex.slice(6, 8), 16),
      ];
    }
  }
  const rgbaMatch = c.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (rgbaMatch) {
    const r = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[1]))));
    const g = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[2]))));
    const b = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[3]))));
    const a = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[4]) * 255))) : 255;
    return [r, g, b, a];
  }
  return [0, 0, 0, 255];
}

class PureCanvas {
  private _width: number;
  private _height: number;
  public data: Uint8ClampedArray;
  private ctx2d: PureContext2D | null = null;

  constructor(width = 16, height = 16) {
    this._width = Math.max(1, Math.floor(width));
    this._height = Math.max(1, Math.floor(height));
    this.data = new Uint8ClampedArray(this._width * this._height * 4);
  }

  public get width(): number {
    return this._width;
  }

  public set width(nextWidth: number) {
    const next = Math.max(1, Math.floor(nextWidth));
    if (next !== this._width) {
      this._width = next;
      this.data = new Uint8ClampedArray(this._width * this._height * 4);
    } else {
      this.data.fill(0);
    }
  }

  public get height(): number {
    return this._height;
  }

  public set height(nextHeight: number) {
    const next = Math.max(1, Math.floor(nextHeight));
    if (next !== this._height) {
      this._height = next;
      this.data = new Uint8ClampedArray(this._width * this._height * 4);
    } else {
      this.data.fill(0);
    }
  }

  public getContext(type: string): PureContext2D | null {
    if (type !== '2d') return null;
    if (!this.ctx2d) {
      this.ctx2d = new PureContext2D(this);
    }
    return this.ctx2d;
  }
}

class PureContext2D {
  public imageSmoothingEnabled = false;
  public fillStyle = '#000000';
  public strokeStyle = '#000000';
  public lineWidth = 1;
  public globalAlpha = 1;

  private canvas: PureCanvas;
  private transform: TransformState = { sx: 1, sy: 1, tx: 0, ty: 0 };
  private stack: TransformState[] = [];
  private arcs: ArcDef[] = [];

  constructor(canvas: PureCanvas) {
    this.canvas = canvas;
  }

  public save() {
    this.stack.push({ ...this.transform });
  }

  public restore() {
    const prev = this.stack.pop();
    if (prev) this.transform = prev;
  }

  public translate(x: number, y: number) {
    this.transform.tx += this.transform.sx * x;
    this.transform.ty += this.transform.sy * y;
  }

  public scale(sx: number, sy: number) {
    this.transform.sx *= sx;
    this.transform.sy *= sy;
  }

  private blendPixel(x: number, y: number, sr: number, sg: number, sb: number, sa: number) {
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height || sa <= 0) return;
    const effA = Math.round((sa * Math.max(0, Math.min(1, this.globalAlpha))) / 255 * 255);
    if (effA <= 0) return;

    const idx = (y * this.canvas.width + x) * 4;
    const dst = this.canvas.data;
    if (effA === 255) {
      dst[idx] = sr;
      dst[idx + 1] = sg;
      dst[idx + 2] = sb;
      dst[idx + 3] = 255;
      return;
    }

    const srcA = effA / 255;
    const dstA = dst[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;

    dst[idx] = Math.round((sr * srcA + dst[idx] * dstA * (1 - srcA)) / outA);
    dst[idx + 1] = Math.round((sg * srcA + dst[idx + 1] * dstA * (1 - srcA)) / outA);
    dst[idx + 2] = Math.round((sb * srcA + dst[idx + 2] * dstA * (1 - srcA)) / outA);
    dst[idx + 3] = Math.round(outA * 255);
  }

  public fillRect(x: number, y: number, w: number, h: number) {
    const [r, g, b, a] = parseCssColor(this.fillStyle);
    if (a === 0 || w === 0 || h === 0) return;
    const xA = this.transform.tx + this.transform.sx * x;
    const xB = this.transform.tx + this.transform.sx * (x + w);
    const yA = this.transform.ty + this.transform.sy * y;
    const yB = this.transform.ty + this.transform.sy * (y + h);

    const minX = Math.max(0, Math.floor(Math.min(xA, xB)));
    const maxX = Math.min(this.canvas.width, Math.ceil(Math.max(xA, xB)));
    const minY = Math.max(0, Math.floor(Math.min(yA, yB)));
    const maxY = Math.min(this.canvas.height, Math.ceil(Math.max(yA, yB)));

    for (let py = minY; py < maxY; py++) {
      for (let px = minX; px < maxX; px++) {
        this.blendPixel(px, py, r, g, b, a);
      }
    }
  }

  public clearRect(x: number, y: number, w: number, h: number) {
    const xA = this.transform.tx + this.transform.sx * x;
    const xB = this.transform.tx + this.transform.sx * (x + w);
    const yA = this.transform.ty + this.transform.sy * y;
    const yB = this.transform.ty + this.transform.sy * (y + h);

    const minX = Math.max(0, Math.floor(Math.min(xA, xB)));
    const maxX = Math.min(this.canvas.width, Math.ceil(Math.max(xA, xB)));
    const minY = Math.max(0, Math.floor(Math.min(yA, yB)));
    const maxY = Math.min(this.canvas.height, Math.ceil(Math.max(yA, yB)));

    for (let py = minY; py < maxY; py++) {
      for (let px = minX; px < maxX; px++) {
        const idx = (py * this.canvas.width + px) * 4;
        this.canvas.data[idx] = 0;
        this.canvas.data[idx + 1] = 0;
        this.canvas.data[idx + 2] = 0;
        this.canvas.data[idx + 3] = 0;
      }
    }
  }

  public beginPath() {
    this.arcs = [];
  }

  public closePath() {
    // Subpath closed implicitly on fill
  }

  public arc(cx: number, cy: number, r: number, startAngle: number, endAngle: number, anticlockwise = false) {
    this.arcs.push({ cx, cy, r, startAngle, endAngle, anticlockwise });
  }

  public fill() {
    const [r, g, b, a] = parseCssColor(this.fillStyle);
    if (a === 0 || this.arcs.length === 0) return;

    for (const arc of this.arcs) {
      const cx = this.transform.tx + this.transform.sx * arc.cx;
      const cy = this.transform.ty + this.transform.sy * arc.cy;
      const rad = Math.abs(arc.r * this.transform.sx);
      const rSq = rad * rad;
      const fullCircle = Math.abs(arc.endAngle - arc.startAngle) >= Math.PI * 2 - 1e-6;
      const upperSemicircle =
        !arc.anticlockwise &&
        Math.abs(arc.startAngle - Math.PI) < 1e-4 &&
        Math.abs(arc.endAngle) < 1e-4;

      const minX = Math.max(0, Math.floor(cx - rad));
      const maxX = Math.min(this.canvas.width - 1, Math.ceil(cx + rad));
      const minY = Math.max(0, Math.floor(cy - rad));
      const maxY = Math.min(this.canvas.height - 1, Math.ceil(cy + rad));

      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const dx = px + 0.5 - cx;
          const dy = py + 0.5 - cy;
          if (dx * dx + dy * dy > rSq) continue;
          if (fullCircle) {
            this.blendPixel(px, py, r, g, b, a);
          } else if (upperSemicircle) {
            if (dy <= 0) this.blendPixel(px, py, r, g, b, a);
          } else {
            this.blendPixel(px, py, r, g, b, a);
          }
        }
      }
    }
  }

  public drawImage(src: PureCanvas, ...args: number[]) {
    if (!src || !src.data) return;
    let sx = 0;
    let sy = 0;
    let sw = src.width;
    let sh = src.height;
    let dx = 0;
    let dy = 0;
    let dw = src.width;
    let dh = src.height;

    if (args.length === 2) {
      [dx, dy] = args;
    } else if (args.length === 4) {
      [dx, dy, dw, dh] = args;
    } else if (args.length === 8) {
      [sx, sy, sw, sh, dx, dy, dw, dh] = args;
    }

    const xA = this.transform.tx + this.transform.sx * dx;
    const xB = this.transform.tx + this.transform.sx * (dx + dw);
    const yA = this.transform.ty + this.transform.sy * dy;
    const yB = this.transform.ty + this.transform.sy * (dy + dh);

    const minX = Math.max(0, Math.floor(Math.min(xA, xB)));
    const maxX = Math.min(this.canvas.width, Math.ceil(Math.max(xA, xB)));
    const minY = Math.max(0, Math.floor(Math.min(yA, yB)));
    const maxY = Math.min(this.canvas.height, Math.ceil(Math.max(yA, yB)));

    for (let py = minY; py < maxY; py++) {
      const localY = (py + 0.5 - this.transform.ty) / this.transform.sy;
      const srcY = Math.floor(sy + ((localY - dy) / dh) * sh);
      if (srcY < 0 || srcY >= src.height) continue;

      for (let px = minX; px < maxX; px++) {
        const localX = (px + 0.5 - this.transform.tx) / this.transform.sx;
        const srcX = Math.floor(sx + ((localX - dx) / dw) * sw);
        if (srcX < 0 || srcX >= src.width) continue;

        const sIdx = (srcY * src.width + srcX) * 4;
        this.blendPixel(
          px,
          py,
          src.data[sIdx],
          src.data[sIdx + 1],
          src.data[sIdx + 2],
          src.data[sIdx + 3]
        );
      }
    }
  }

  public createImageData(w: number, h: number) {
    return {
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    };
  }

  public getImageData(x: number, y: number, w: number, h: number) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let row = 0; row < h; row++) {
      const sy = y + row;
      if (sy < 0 || sy >= this.canvas.height) continue;
      for (let col = 0; col < w; col++) {
        const sx = x + col;
        if (sx < 0 || sx >= this.canvas.width) continue;
        const sIdx = (sy * this.canvas.width + sx) * 4;
        const dIdx = (row * w + col) * 4;
        out[dIdx] = this.canvas.data[sIdx];
        out[dIdx + 1] = this.canvas.data[sIdx + 1];
        out[dIdx + 2] = this.canvas.data[sIdx + 2];
        out[dIdx + 3] = this.canvas.data[sIdx + 3];
      }
    }
    return { width: w, height: h, data: out };
  }

  public putImageData(imgData: { width: number; height: number; data: Uint8ClampedArray }, dx: number, dy: number) {
    for (let row = 0; row < imgData.height; row++) {
      const ty = dy + row;
      if (ty < 0 || ty >= this.canvas.height) continue;
      for (let col = 0; col < imgData.width; col++) {
        const tx = dx + col;
        if (tx < 0 || tx >= this.canvas.width) continue;
        const sIdx = (row * imgData.width + col) * 4;
        const dIdx = (ty * this.canvas.width + tx) * 4;
        this.canvas.data[dIdx] = imgData.data[sIdx];
        this.canvas.data[dIdx + 1] = imgData.data[sIdx + 1];
        this.canvas.data[dIdx + 2] = imgData.data[sIdx + 2];
        this.canvas.data[dIdx + 3] = imgData.data[sIdx + 3];
      }
    }
  }
}

// Install PureCanvas before importing SpriteAtlas so SpriteAtlas renders all sprites in Node
(globalThis as unknown as { document: unknown }).document = {
  createElement: (tag: string) => {
    if (tag === 'canvas') return new PureCanvas(16, 16);
    return {};
  },
};

// --- Minimal Zero-Dependency PNG Encoder ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width: number, height: number, rgba: Uint8ClampedArray): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    const srcStart = y * stride;
    for (let i = 0; i < stride; i++) {
      raw[rowStart + 1 + i] = rgba[srcStart + i];
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  const { SpriteAtlas } = await import('../src/game/sprites.ts');
  const atlas = SpriteAtlas.get();
  const namedSprites = atlas.getNamedSprites();

  const outRoot = path.resolve(process.cwd(), 'src/game/spriteAssets');
  if (fs.existsSync(outRoot)) {
    fs.rmSync(outRoot, { recursive: true, force: true });
  }
  fs.mkdirSync(outRoot, { recursive: true });

  // Shelf-pack sprites into composite spritesheet.png
  const PADDING = 2;
  const MAX_SHEET_WIDTH = 512;
  let curX = PADDING;
  let curY = PADDING;
  let rowHeight = 0;
  let sheetWidth = 0;

  interface PackedEntry {
    key: string;
    category: string;
    file: string;
    width: number;
    height: number;
    sheetX: number;
    sheetY: number;
    canvas: PureCanvas;
  }

  const packed: PackedEntry[] = [];

  for (const item of namedSprites) {
    const c = item.canvas as unknown as PureCanvas;
    const w = c.width;
    const h = c.height;
    if (curX + w + PADDING > MAX_SHEET_WIDTH) {
      curX = PADDING;
      curY += rowHeight + PADDING;
      rowHeight = 0;
    }

    const relFile = `${item.category}/${item.key}.png`;
    const absFile = path.join(outRoot, relFile);
    fs.mkdirSync(path.dirname(absFile), { recursive: true });
    const pngBuffer = encodeRgbaToPng(w, h, c.data);
    fs.writeFileSync(absFile, pngBuffer);

    packed.push({
      key: item.key,
      category: item.category,
      file: relFile,
      width: w,
      height: h,
      sheetX: curX,
      sheetY: curY,
      canvas: c,
    });

    sheetWidth = Math.max(sheetWidth, curX + w + PADDING);
    rowHeight = Math.max(rowHeight, h);
    curX += w + PADDING;
  }

  const sheetHeight = curY + rowHeight + PADDING;
  const sheetRgba = new Uint8ClampedArray(sheetWidth * sheetHeight * 4);

  for (const p of packed) {
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x < p.width; x++) {
        const sIdx = (y * p.width + x) * 4;
        const dIdx = ((p.sheetY + y) * sheetWidth + (p.sheetX + x)) * 4;
        sheetRgba[dIdx] = p.canvas.data[sIdx];
        sheetRgba[dIdx + 1] = p.canvas.data[sIdx + 1];
        sheetRgba[dIdx + 2] = p.canvas.data[sIdx + 2];
        sheetRgba[dIdx + 3] = p.canvas.data[sIdx + 3];
      }
    }
  }

  const sheetFile = 'spritesheet.png';
  fs.writeFileSync(path.join(outRoot, sheetFile), encodeRgbaToPng(sheetWidth, sheetHeight, sheetRgba));

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    totalSprites: packed.length,
    sheetWidth,
    sheetHeight,
    sheetFile,
    sprites: packed.map(({ canvas: _c, ...meta }) => meta),
  };

  fs.writeFileSync(path.join(outRoot, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const byCat: Record<string, number> = {};
  for (const p of packed) {
    byCat[p.category] = (byCat[p.category] || 0) + 1;
  }

  console.log(`Exported ${packed.length} sprite PNG files + ${sheetFile} (${sheetWidth}x${sheetHeight})`);
  console.log('Breakdown:', byCat);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
