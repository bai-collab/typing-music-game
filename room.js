// 我的房間：斜看的小房間，單字圖擺在地板格子上，徽章掛在牆上。
// 物件的畫法用 sprite-view.js 的 paintSprite；這裡負責房間本身、點選和擺放。

const ROOM_CELLS = 8;          // 地板每邊幾格
const CELL = 30;               // 一格的寬度，和 2.5D 圖最大的寬度一樣
const WALL_H = 90;             // 牆的高度
const ROOM_W = 360, ROOM_H = 262; // 畫布的點數
const DIAGONAL = Math.SQRT1_2; // 房間轉了 45 度，往旁邊和往前各走這麼多
const ROOM_X = ROOM_W / 2, ROOM_Y = 92; // 後方牆角的位置
const WALL_SLOTS = 14;         // 牆上可以掛幾個徽章，左右牆各一半
const HAND = -2, NOTHING = -1;

// 房間裡的位置（u 往右前、v 往左前）換成畫面上的點。
const roomToScreen = (u, v, z = 0) => ({
  x: ROOM_X + (u - v) * DIAGONAL,
  y: ROOM_Y + (u + v) * DIAGONAL * TILT_SIN - z * TILT_COS,
});

// 會轉一圈的圖有四個方向；背面沒畫東西的圖只有左右兩個方向。
function roomAngles(name) {
  const { swing, start = START_ANGLE } = SPRITES[name];
  const first = start > 0 ? Math.PI / 4 : -Math.PI / 4;
  return swing ? [first, -first] : [0, 1, 2, 3].map(turn => first + turn * Math.PI / 2);
}

// canvas 是房間，wall 是疊在上面放徽章的元素。內容有變動就呼叫 onChange。
function createRoom(canvas, wall, onChange) {
  canvas.width = ROOM_W;
  canvas.height = ROOM_H;
  const context = canvas.getContext('2d');
  const size = ROOM_CELLS * CELL;
  const items = new Map();   // 單字 → { i, j, turn }
  const badges = [];         // 牆上每一格掛的徽章
  let owner = new Int16Array(ROOM_W * ROOM_H); // 每一點是哪個物件，點選時用
  let names = [];
  let hand = null;           // 從收藏拿起來、還沒放下的單字
  let selected = null;       // 房間裡選到的單字
  let hover = null;          // 滑鼠指著的格子

  const at = (i, j) => [...items].find(([, item]) => item.i === i && item.j === j)?.[0] ?? null;

  function paint() {
    const image = context.createImageData(ROOM_W, ROOM_H);
    const near = new Float32Array(ROOM_W * ROOM_H).fill(-Infinity);
    owner = new Int16Array(ROOM_W * ROOM_H).fill(NOTHING);
    paintShell(image.data);
    names = [...items.keys()];
    names.forEach((name, index) => paintItem(image, near, name, items.get(name), index));
    if (hand && hover && !at(hover.i, hover.j)) {
      paintItem(image, near, hand, { ...hover, turn: 0 }, HAND);
      for (let p = 0; p < owner.length; p++) if (owner[p] === HAND) image.data[p * 4 + 3] = 190; // 還沒放下的，畫淡一點
    }
    if (selected) outline(image.data, names.indexOf(selected));
    context.putImageData(image, 0, 0);
  }

  function paintItem(image, near, name, { i, j, turn }, index) {
    const u = (i + 0.5) * CELL, v = (j + 0.5) * CELL;
    const { x, y } = roomToScreen(u, v);
    paintSprite(image, near, name, roomAngles(name)[turn], { dot: 1, x, y, back: (u + v) * DIAGONAL, onDot: p => { owner[p] = index; } });
  }

  // 地板和兩面牆：逐點反推這一點在房間的哪裡，再決定顏色。
  function paintShell(pixels) {
    const taken = new Map([...items].map(([name, { i, j }]) => [j * ROOM_CELLS + i, name]));
    const put = (p, r, g, b) => { pixels[p * 4] = r; pixels[p * 4 + 1] = g; pixels[p * 4 + 2] = b; pixels[p * 4 + 3] = 255; };
    for (let py = 0; py < ROOM_H; py++) for (let px = 0; px < ROOM_W; px++) {
      const p = py * ROOM_W + px;
      const side = (px + 0.5 - ROOM_X) / DIAGONAL, front = (py + 0.5 - ROOM_Y) / DIAGONAL / TILT_SIN;
      const u = (front + side) / 2, v = (front - side) / 2;
      if (u >= 0 && v >= 0 && u < size && v < size) {
        const i = Math.floor(u / CELL), j = Math.floor(v / CELL);
        let light = (i + j) % 2 ? 1 : 0.94;
        if (u % CELL < 1 || v % CELL < 1) light *= 0.9;
        if (taken.has(j * ROOM_CELLS + i)) { // 腳下的影子
          const { radius } = buildSprite(taken.get(j * ROOM_CELLS + i));
          if (Math.hypot(u % CELL - CELL / 2, v % CELL - CELL / 2) < Math.min(radius * 0.8, CELL / 2)) light *= 0.78;
        }
        if (hover && hover.i === i && hover.j === j && (hand || selected)) put(p, 201, 243, 107);
        else put(p, 214 * light, 164 * light, 110 * light);
        continue;
      }
      const along = Math.abs(side);
      const z = (along * DIAGONAL * TILT_SIN - (py + 0.5 - ROOM_Y)) / TILT_COS;
      if (along < size && z >= 0 && z < WALL_H) {
        const light = side < 0 ? 1 : 0.88;
        if (z < 5) put(p, 250 * light, 244 * light, 230 * light); // 踢腳板
        else if (Math.floor(along / 10) % 2) put(p, 143 * light, 196 * light, 201 * light);
        else put(p, 153 * light, 205 * light, 209 * light);
      } else if (u < size + 5 && v < size + 5 && (u >= size || v >= size) && u >= 0 && v >= 0) {
        put(p, ...(side < 0 ? [140, 98, 62] : [118, 82, 52])); // 地板的厚度
      }
    }
  }

  // 選到的物件外圍描一圈亮邊。
  function outline(pixels, index) {
    for (let p = ROOM_W; p < owner.length - ROOM_W; p++) {
      if (owner[p] === index) continue;
      if (![p - 1, p + 1, p - ROOM_W, p + ROOM_W].some(next => owner[next] === index)) continue;
      pixels.set([201, 243, 107, 255], p * 4);
    }
  }

  function paintBadges() {
    wall.replaceChildren(...badges.map((badge, slot) => {
      if (!badge) return '';
      const button = document.createElement('button');
      const onLeft = slot < WALL_SLOTS / 2, column = slot % (WALL_SLOTS / 2);
      // 上下兩排錯開，像照片牆
      const along = (column + 1) / (WALL_SLOTS / 2 + 1) * size, z = column % 2 ? 48 : 72;
      const { x, y } = onLeft ? roomToScreen(0, along, z) : roomToScreen(along, 0, z);
      button.type = 'button';
      button.className = `room-badge ${onLeft ? 'left' : 'right'}`;
      button.textContent = badge.icon;
      button.title = `${badge.name}（點一下收回）`;
      button.setAttribute('aria-label', button.title);
      button.style.left = `${x / ROOM_W * 100}%`;
      button.style.top = `${y / ROOM_H * 100}%`;
      button.addEventListener('click', () => toggleBadge(badge));
      return button;
    }));
  }

  function changed() {
    paint();
    onChange();
  }

  // 滑鼠或手指指到哪個物件、哪一格。
  function spot(event) {
    const box = canvas.getBoundingClientRect();
    const px = Math.floor((event.clientX - box.left) / box.width * ROOM_W), py = Math.floor((event.clientY - box.top) / box.height * ROOM_H);
    if (px < 0 || py < 0 || px >= ROOM_W || py >= ROOM_H) return { name: null, cell: null };
    const side = (px + 0.5 - ROOM_X) / DIAGONAL, front = (py + 0.5 - ROOM_Y) / DIAGONAL / TILT_SIN;
    const i = Math.floor((front + side) / 2 / CELL), j = Math.floor((front - side) / 2 / CELL);
    const inside = i >= 0 && j >= 0 && i < ROOM_CELLS && j < ROOM_CELLS;
    return { name: names[owner[py * ROOM_W + px]] ?? null, cell: inside ? { i, j } : null };
  }

  canvas.addEventListener('pointermove', event => {
    const { name, cell } = spot(event);
    canvas.style.cursor = name || (cell && (hand || selected)) ? 'pointer' : 'default';
    if (hover?.i === cell?.i && hover?.j === cell?.j) return;
    hover = cell;
    if (hand || selected) paint();
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    if (hand || selected) paint();
  });
  canvas.addEventListener('click', event => {
    const { name: touched, cell } = spot(event);
    const name = touched ?? (cell && at(cell.i, cell.j)); // 點到腳邊的地板也算點到它
    const moving = hand ?? selected;
    // 手上有東西時以格子為準，才放得到別的東西後面；空手時點哪個就選哪個。
    if (hand ? cell && !at(cell.i, cell.j) : moving && !name && cell) {
      items.set(moving, { i: cell.i, j: cell.j, turn: items.get(moving)?.turn ?? 0 });
      selected = moving;
      hand = null;
    } else if (name) {
      selected = name === selected ? null : name;
      hand = null;
    } else {
      selected = null;
    }
    changed();
  });

  function toggleBadge(badge) {
    const slot = badges.indexOf(badge);
    if (slot >= 0) badges[slot] = null;
    else {
      const free = Array.from({ length: WALL_SLOTS }, (_, index) => index).find(index => !badges[index]);
      if (free === undefined) return;
      for (let index = badges.length; index < free; index++) badges[index] = null;
      badges[free] = badge;
    }
    paintBadges();
    onChange();
  }

  // 把目前的擺設整理成要存的樣子。
  const layout = () => ({
    items: Object.fromEntries([...items].map(([name, { i, j, turn }]) => [name, [i, j, turn]])),
    badges: Array.from(badges, badge => badge?.icon ?? null),
  });

  paint();
  return {
    layout,
    count: () => items.size,
    has: name => items.has(name),
    hasBadge: badge => badges.includes(badge),
    hand: () => hand,
    selected: () => selected,
    // 從收藏拿起一個東西；已經在房間裡的就改成選取它，再按一次就放回去。
    take(name) {
      if (items.has(name)) { selected = name === selected ? null : name; hand = null; }
      else { hand = name === hand ? null : name; selected = null; }
      changed();
    },
    turn() {
      const item = items.get(selected);
      item.turn = (item.turn + 1) % roomAngles(selected).length;
      changed();
    },
    putBack() {
      items.delete(selected);
      selected = null;
      changed();
    },
    toggleBadge,
    drop() { // 放下手上的東西、取消選取
      hand = selected = null;
      changed();
    },
    // 擺回存起來的樣子；list 是 [單字, [i, j, 方向]]，newBadges 是每一格掛的徽章。
    fill(list, newBadges) {
      items.clear();
      for (const [name, [i, j, turn]] of list) items.set(name, { i, j, turn: turn % roomAngles(name).length });
      badges.splice(0, badges.length, ...newBadges);
      hand = selected = null;
      paintBadges();
      changed();
    },
  };
}
