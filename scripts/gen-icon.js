// 生成应用图标 assets/icon.png（256×256，渐变 + 圆角 + 白色对勾）
// 纯 Node 实现，无第三方依赖
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 256;

// ---- 像素绘制 ----
const buf = Buffer.alloc(SIZE * SIZE * 4); // RGBA
const radius = 52;
const top = [99, 102, 241];    // #6366f1
const bottom = [139, 92, 246]; // #8b5cf6

function inRoundedRect(x, y) {
  const cx = Math.min(Math.max(x, radius), SIZE - 1 - radius);
  const cy = Math.min(Math.max(y, radius), SIZE - 1 - radius);
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

// 点到线段的距离（用于画对勾）
function segDist(px, py, ax, ay, bx, by) {
  const abx = bx - ax, aby = by - ay;
  const apx = px - ax, apy = py - ay;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / (abx * abx + aby * aby)));
  const dx = px - (ax + abx * t), dy = py - (ay + aby * t);
  return Math.sqrt(dx * dx + dy * dy);
}

// 对勾两条线：A->B->C
const A = [82, 130], B = [114, 162], C = [180, 92];
const thickness = 16;
function isCheck(x, y) {
  return Math.min(segDist(x, y, A[0], A[1], B[0], B[1]), segDist(x, y, B[0], B[1], C[0], C[1])) <= thickness;
}

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    const t = y / (SIZE - 1);
    let r = Math.round(top[0] + (bottom[0] - top[0]) * t);
    let g = Math.round(top[1] + (bottom[1] - top[1]) * t);
    let b = Math.round(top[2] + (bottom[2] - top[2]) * t);
    let a = 255;
    if (!inRoundedRect(x, y)) a = 0;
    else if (isCheck(x, y)) { r = 255; g = 255; b = 255; }
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = a;
  }
}

// ---- PNG 编码 ----
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;   // bit depth
ihdr[9] = 6;   // color type RGBA
ihdr[10] = 0;  // compression
ihdr[11] = 0;  // filter
ihdr[12] = 0;  // interlace

// 每行前加 filter type 0
const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0;
  buf.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0))
]);

const out = path.join(__dirname, '..', 'assets', 'icon.png');
fs.writeFileSync(out, png);
console.log('生成图标：', out, png.length, 'bytes');

// ---- 打包为 ICO（Vista+ 支持 PNG 压缩条目），供桌面快捷方式使用 ----
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);   // reserved
icoHeader.writeUInt16LE(1, 2);   // type: 1 = icon
icoHeader.writeUInt16LE(1, 4);   // count

const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0;                 // width 256（0 表示 256）
icoEntry[1] = 0;                 // height 256
icoEntry[2] = 0;                 // color count
icoEntry[3] = 0;                 // reserved
icoEntry.writeUInt16LE(1, 4);    // planes
icoEntry.writeUInt16LE(32, 6);   // bit count
icoEntry.writeUInt32LE(png.length, 8);   // bytes in resource
icoEntry.writeUInt32LE(22, 12);  // image offset（6 + 16）

const ico = Buffer.concat([icoHeader, icoEntry, png]);
const icoOut = path.join(__dirname, '..', 'assets', 'icon.ico');
fs.writeFileSync(icoOut, ico);
console.log('生成图标：', icoOut, ico.length, 'bytes');
