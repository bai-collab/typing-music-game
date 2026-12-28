// 2.5D 疊層圖：每樣東西由很多張橫切面由下往上疊起來，轉動時就有立體感。
// 形狀寫在 sprites.js；這裡負責疊、打光、轉動。

const SPRITE_W = 96, SPRITE_H = 96; // 畫布的點數，網頁上放大兩倍顯示
const DOT = 2;                        // 一格佔幾點
const TILT_SIN = 0.45, TILT_COS = 0.89; // 俯看的角度
const LIGHT = [-0.45, 0.5, 0.74];     // 光從左前上方來，不跟著物件轉
const SECONDS_PER_TURN = 9;
const START_ANGLE = -0.5;
const SWING = 0.6;                     // 左右擺動時，最多轉多少

const spriteCache = new Map();

// 把形狀切成一格一格，只留看得到的表面，並算出每一格朝哪邊。
function buildSprite(name) {
  if (spriteCache.has(name)) return spriteCache.get(name);
  const { size: [w, d, h], at } = SPRITES[name];
  const row = w + 2, layer = row * (d + 2); // 四周多留一格空的，查鄰居時不用管邊界
  const colors = new Int32Array(layer * (h + 2)).fill(-1);
  for (let z = 0; z < h; z++) for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    const color = at(x - (w - 1) / 2, y - (d - 1) / 2, z);
    if (color) colors[(z + 1) * layer + (y + 1) * row + x + 1] = parseInt(color.slice(1), 16);
  }
  const cells = [];
  for (let z = 0; z < h; z++) for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    const here = (z + 1) * layer + (y + 1) * row + x + 1, color = colors[here];
    if (color < 0) continue;
    let nx = 0, ny = 0, nz = 0, open = 0;
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (colors[here + c * layer + b * row + a] >= 0) continue;
      nx += a; ny += b; nz += c; open++;
    }
    if (!open) continue;
    const length = Math.hypot(nx, ny, nz) || 1;
    cells.push({
      x: x - (w - 1) / 2, y: y - (d - 1) / 2, z,
      nx: nx / length, ny: ny / length, nz: nz / length,
      shade: Math.min(1, 0.72 + open / 40), // 凹進去的角落暗一點
      r: color >> 16, g: color >> 8 & 255, b: color & 255,
    });
  }
  const sprite = { cells, height: h, radius: Math.hypot(w, d) / 2 };
  spriteCache.set(name, sprite);
  return sprite;
}

// turn 從 0 一直增加，換算成現在要從哪個角度看。
function angleOf(name, turn) {
  const { swing, start = swing ? 0 : START_ANGLE } = SPRITES[name];
  return swing ? start + Math.sin(turn) * SWING : start + turn;
}

function drawSprite(canvas, name, angle, lift = 0) {
  const context = canvas.getContext('2d');
  const image = context.createImageData(SPRITE_W, SPRITE_H);
  const near = new Float32Array(SPRITE_W * SPRITE_H).fill(-Infinity);
  const floor = SPRITE_H / 2 + buildSprite(name).height * TILT_COS * DOT / 2; // 整個物件上下置中
  paintSprite(image, near, name, angle, { dot: DOT, x: SPRITE_W / 2, y: floor - lift * DOT });
  if (SPRITES[name].outline) drawOutline(image, SPRITES[name].outline);
  context.putImageData(image, 0, 0);
}

// 在圖的外圍描一圈細邊。
function drawOutline({ data: pixels, width, height }, color) {
  const rgb = parseInt(color.slice(1), 16), edge = [];
  const filled = (x, y) => x >= 0 && y >= 0 && x < width && y < height && pixels[(y * width + x) * 4 + 3] > 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) edge.push((y * width + x) * 4);
  }
  for (const i of edge) pixels.set([rgb >> 16, rgb >> 8 & 255, rgb & 255, 255], i);
}

// 把一個物件畫進 image，底部中心在 (x, y)。near 記每一點目前畫的東西有多近，近的才蓋得過遠的；
// 同一張圖要放好幾個物件時，back 是這個物件離觀看的人多近，onDot 會收到每個畫上去的點。
function paintSprite({ data: pixels, width, height }, near, name, angle, { dot, x: midX, y: floor, back = 0, onDot }) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  for (const cell of buildSprite(name).cells) {
    const x = cos * cell.x - sin * cell.y, y = sin * cell.x + cos * cell.y;
    const depth = (y + back) * TILT_COS + cell.z * TILT_SIN;
    const facing = (cos * cell.nx - sin * cell.ny) * LIGHT[0] + (sin * cell.nx + cos * cell.ny) * LIGHT[1] + cell.nz * LIGHT[2];
    const light = Math.round((0.72 + 0.4 * facing) * cell.shade * 8) / 8; // 亮度分成幾階，才像像素圖
    const left = Math.round(midX + x * dot) - 1, top = Math.round(floor + (y * TILT_SIN - cell.z * TILT_COS) * dot) - 2;
    for (let py = Math.max(0, top); py < Math.min(height, top + dot + 1); py++) {
      for (let px = Math.max(0, left); px < Math.min(width, left + dot + 1); px++) {
        const i = py * width + px;
        if (near[i] >= depth) continue;
        near[i] = depth;
        pixels[i * 4] = cell.r * light;
        pixels[i * 4 + 1] = cell.g * light;
        pixels[i * 4 + 2] = cell.b * light;
        pixels[i * 4 + 3] = 255;
        if (onDot) onDot(i);
      }
    }
  }
}

// 要不要轉：沒選過就照電腦的「減少動畫」設定；點一下圖可以切換，並記在這台電腦。
const SPIN_KEY = 'typing-game-spin';
let spinning = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
try {
  const saved = localStorage.getItem(SPIN_KEY);
  if (saved) spinning = saved === 'on';
} catch { /* 瀏覽器不讓網頁存東西時，就用電腦的設定 */ }

function toggleSpin() {
  spinning = !spinning;
  try { localStorage.setItem(SPIN_KEY, spinning ? 'on' : 'off'); } catch { /* 同上 */ }
}

// 在一張畫布上顯示單字的圖。show 傳入沒有圖的字時，畫布會收起來。
// facing 是一開始從哪個角度看；不寫就照每張圖自己的設定。只能左右擺動的圖不受影響。
function createSpriteView(canvas, facing) {
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  canvas.title = '點一下可以轉動或停止';
  canvas.addEventListener('click', toggleSpin);
  let name = null, turn = 0, frame = 0, lastDraw = 0;
  const view = () => facing === undefined || SPRITES[name].swing ? angleOf(name, turn) : facing + turn;

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const passed = now - lastDraw;
    if (!spinning || passed < 40) return; // 每秒約 25 張就夠
    lastDraw = now;
    const box = canvas.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return; // 捲到畫面外就不用畫
    turn += Math.min(passed, 100) / 1000 / SECONDS_PER_TURN * Math.PI * 2;
    drawSprite(canvas, name, view());
  }

  return {
    show(word) {
      cancelAnimationFrame(frame);
      name = Object.hasOwn(SPRITES, word) ? word : null;
      canvas.hidden = !name;
      if (!name) return;
      turn = 0;
      drawSprite(canvas, name, view());
      frame = requestAnimationFrame(tick);
    },
  };
}
