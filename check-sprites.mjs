// 檢查單字的圖，並排成一張 PNG 來看（每個字一列，四個角度）。
//   node check-sprites.mjs                          檢查全部，不出圖
//   node check-sprites.mjs <輸出.png> cat dog cow    檢查全部，並畫出這幾個字
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = import.meta.dirname;
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const files = ['words.js', 'sprites.js', ...fs.readdirSync(path.join(root, 'sprites')).filter(f => f.endsWith('.js')).sort().map(f => `sprites/${f}`), 'sprite-view.js'];
const { SPRITES, WORD_LISTS, SPRITE_W, SPRITE_H, drawSprite } = new Function('window',
  `${files.map(read).join('\n')}
return { SPRITES, WORD_LISTS, SPRITE_W, SPRITE_H, drawSprite };`)({ matchMedia: () => ({ matches: false }) });

const words = new Set(Object.values(WORD_LISTS).flatMap(text => text.trim().split('\n').map(line => line.split('|')[0].trim())));
function render(name, angle, lift) {
  let pixels;
  drawSprite({ getContext: () => ({ createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), putImageData: image => { pixels = image.data; } }) }, name, angle, lift);
  return pixels;
}

const problems = [];
for (const [name, { size, at }] of Object.entries(SPRITES)) {
  const say = text => problems.push(`${name}：${text}`);
  if (!name.startsWith('@') && !words.has(name)) say('單字表裡沒有這個字');
  if (size.some(n => !Number.isInteger(n) || n < 1 || n > 30)) { say(`size ${size} 要是 1～30 的整數`); continue; }
  const [w, d, h] = size, bad = new Set();
  let count = 0, bottom = false;
  for (let z = 0; z < h; z++) for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    const color = at(x - (w - 1) / 2, y - (d - 1) / 2, z);
    if (color === null) continue;
    count++;
    if (z === 0) bottom = true;
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) bad.add(String(color));
  }
  if (bad.size) { say(`顏色寫錯：${[...bad].slice(0, 3).join('、')}`); continue; }
  if (count < 60) { say(`只有 ${count} 格，幾乎是空的`); continue; }
  if (!bottom) say('最底層是空的，會浮在半空，位置也會偏');
  for (let i = 0; i < 48; i++) {
    const pixels = render(name, i / 48 * Math.PI * 2, 4);
    let cut = false;
    for (let y = 0; y < SPRITE_H; y++) for (let x = 0; x < SPRITE_W; x++) {
      if ((x === 0 || y === 0 || x === SPRITE_W - 1 || y === SPRITE_H - 1) && pixels[(y * SPRITE_W + x) * 4 + 3]) cut = true;
    }
    if (cut) { say('轉動時會超出畫布，請縮小'); break; }
  }
}

function savePng(file, width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  const part = (type, body) => {
    const data = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(data.length + 8);
    out.writeUInt32BE(body.length); data.copy(out, 4); out.writeUInt32BE(zlib.crc32(data), data.length + 4);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 6], 8);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}

const [output, ...chosen] = process.argv.slice(2);
if (output) {
  const missing = chosen.filter(name => !Object.hasOwn(SPRITES, name));
  if (missing.length) problems.push(`還沒有圖：${missing.join('、')}`);
  const names = chosen.filter(name => Object.hasOwn(SPRITES, name));
  const angles = [-0.5, 0.6, 2.2, 3.9], zoom = 2, perRow = names.length > 6 ? 2 : 1;
  const width = SPRITE_W * zoom * angles.length * perRow, height = SPRITE_H * zoom * Math.ceil(names.length / perRow);
  const image = Buffer.alloc(width * height * 4);
  for (let i = 0; i < image.length; i += 4) image.set([18, 39, 43, 255], i); // 遊戲裡的底色
  names.forEach((name, n) => angles.forEach((angle, a) => {
    const pixels = render(name, angle, 0);
    const left = ((n % perRow) * angles.length + a) * SPRITE_W * zoom, top = Math.floor(n / perRow) * SPRITE_H * zoom;
    for (let y = 0; y < SPRITE_H * zoom; y++) for (let x = 0; x < SPRITE_W * zoom; x++) {
      const from = (Math.floor(y / zoom) * SPRITE_W + Math.floor(x / zoom)) * 4;
      if (pixels[from + 3]) image.set(pixels.subarray(from, from + 4), ((top + y) * width + left + x) * 4);
    }
  }));
  savePng(output, width, height, image);
  console.log(`已存 ${output}；順序（由左到右、由上到下，每個字四個角度）：${names.join('、')}`);
}
console.log(problems.length ? problems.join('\n') : `${Object.keys(SPRITES).length} 個圖都沒問題`);
process.exitCode = problems.length ? 1 : 0;
