// 團戰畫面：每個同學一個小黑影一起打魔王，魔王瞄準和放範圍技也有動作。學生畫面和老師畫面共用。
// 服務給的 state.raid：party 一個字母代表一個人（. 站著、! 正在打、x 倒下、- 不在），
// aim 是被瞄準的人排第幾個（沒有是 -1），last 是上一次瞄準的結果，marks 是要標名字的人。
// 電腦關掉動畫效果時，動作只停在看得懂的那一格。
(() => {
  // 四種身形，臉朝右；# 是黑影。
  const SHAPES = [
    ['......#.......', '.....##.......', '....####......', '...######...#.', '.##########.#.', '....####....#.', '....#####...#.', '....####....#.', '...######...#.', '..##########..', '..#######...#.', '..#######...#.', '..#######...#.', '..#######...#.', '.#########..#.', '...##..##.....', '...##..##.....'],
    ['..............', '....####......', '...######.....', '...######...#.', '...######...#.', '...#####....#.', '....####....#.', '...######...#.', '..########..#.', '..#########.#.', '..##########..', '..#######..#..', '...######.....', '...######.....', '...##.###.....', '...##..##.....', '..###..###....'],
    ['..............', '...#####......', '..########....', '..#######.....', '...######..#..', '...#####....#.', '....####....##', '...######...##', '..########..##', '..############', '..#######...##', '...######...##', '...######...#.', '...######..#..', '...##.##......', '...##..##.....', '..###..###....'],
    ['...#....#.....', '...##..##.....', '...######.....', '..########....', '...######.....', '...#####...##.', '....####...##.', '..#######..##.', '.#########.#..', '.###########..', '.#.#######....', '...######.....', '...######.....', '...#######....', '...##..##.....', '...##..##.....', '..###..###....'],
  ];
  const SHADE_W = 16, SHADE_H = 19; // 含一圈細邊
  const BLACK = '#05080a';
  const EDGE = { '.': '#8ea4ad', '!': '#fff0a0', x: '#56646a', aim: '#ff5a4f' };
  const KIND = { fire: ['#ffd23f', '#ff8a1f', '#e23c1f'], ice: ['#eafcff', '#8fdcff', '#3f9fe0'], fog: ['#cfa8ff', '#7a4fb0', '#4b2d6b'] };
  const BOLTS = ['#ffd23f', '#8fd6ff', '#c9f36b', '#ff8fc0'];
  const NAMES_MAX = 8;
  const FRAME_MS = 45;     // 每秒約 22 張
  const HIT_MS = 420, ORB_MS = 800, WAVE_MS = 1200;
  const { min, max, round, floor, ceil, sin, cos, sqrt, PI } = Math;
  const mix = (a, b, k) => a + (b - a) * k;
  const noise = n => Math.abs(sin(n * 127.1 + 3.7) * 43758.5453) % 1;

  const drawn = new Map();
  function shade(shape, color) {
    const key = shape + color;
    if (drawn.has(key)) return drawn.get(key);
    const canvas = Object.assign(document.createElement('canvas'), { width: SHADE_W, height: SHADE_H });
    const context = canvas.getContext('2d'), rows = SHAPES[shape];
    const full = (x, y) => rows[y]?.[x] === '#';
    for (let y = -1; y <= rows.length; y++) for (let x = -1; x <= 14; x++) {
      const near = full(x - 1, y) || full(x + 1, y) || full(x, y - 1) || full(x, y + 1);
      if (!full(x, y) && !near) continue;
      context.fillStyle = full(x, y) ? BLACK : color;
      context.fillRect(x + 1, y + 1, 1, 1);
    }
    drawn.set(key, canvas);
    return canvas;
  }

  // field(box) 回傳黑影可以站的範圍（相對於畫布，單位是網頁上的點）；hero 是自己的圖，老師畫面沒有。
  window.createRaid = (canvas, labels, { pixel, boss, hero = null, field }) => {
    const context = canvas.getContext('2d');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raid = null, area = null, self = -1, frame = 0, drewAt = 0, places = [], size = '';
    let seenAim = 0, seenLast = 0, seenArea = 0, fresh = true;
    let shots = [];
    const hits = new Map(); // 第幾個人 → 這一下從什麼時候開始

    const dot = (x, y, side, color) => {
      const s = max(1, round(side));
      context.fillStyle = color;
      context.fillRect(round(x - s / 2), round(y - s / 2), s, s);
    };

    const spot = (element, box, down = 0.5) => {
      const part = element.getBoundingClientRect();
      return { x: (part.left + part.width / 2 - box.left) / pixel, y: (part.top + part.height * down - box.top) / pixel };
    };

    // 排隊形：由前往後站好幾排，前排靠近魔王。人數變了或畫面大小變了才重排。
    function arrange(box) {
      const area = field(box), count = raid.party.length;
      const key = [count, box.width, box.height, area.left, area.right, area.top, area.bottom].map(round).join();
      if (key === size) return;
      size = key;
      Object.assign(canvas, { width: round(box.width / pixel), height: round(box.height / pixel) });
      const left = area.left / pixel, right = area.right / pixel, top = area.top / pixel + SHADE_H, bottom = area.bottom / pixel;
      const rowsMax = max(1, floor((bottom - top) / (SHADE_H * 0.62)) + 1);
      const rows = min(rowsMax, max(1, ceil(count / max(1, floor((right - left) / (SHADE_W + 1))))), count);
      const columns = ceil(count / rows), step = min(SHADE_W + 5, (right - left) / (columns + 0.5));
      const gap = rows > 1 ? min(SHADE_H, (bottom - top) / (rows - 1)) : 0;
      places = Array.from({ length: count }, (_, i) => {
        const row = i % rows, column = floor(i / rows);
        return { x: right - (column + 0.5 + (row % 2) / 2) * step + (noise(i) - 0.5) * 2, y: bottom - (rows - 1 - row) * gap };
      });
    }

    const center = slot => (slot === self && hero ? null : places[slot] && { x: places[slot].x, y: places[slot].y - SHADE_H / 2 });

    function person(slot, now) {
      const mark = raid.party[slot], at = places[slot];
      if (slot === self || mark === '-' || !at) return;
      const image = shade(floor(noise(slot + 5) * SHAPES.length), raid.aim === slot ? EDGE.aim : EDGE[mark]);
      if (mark === 'x') { // 躺在地上
        context.save();
        context.translate(round(at.x), round(at.y));
        context.rotate(-PI / 2);
        context.drawImage(image, 0, -round(SHADE_H / 2));
        context.restore();
        return;
      }
      const t = hits.has(slot) ? (now - hits.get(slot)) / HIT_MS : 1;
      const push = t < 1 ? (calm.matches ? 3 : round(sin(t * PI) * 4)) : 0;
      const hop = t < 1 && !calm.matches ? round(sin(t * PI) * 3) : 0;
      context.drawImage(image, round(at.x - SHADE_W / 2) + push, round(at.y - SHADE_H) - hop);
    }

    // 黑影打出去的小光點，飛向魔王。
    function bolt(slot, now, target) {
      const t = (now - hits.get(slot)) / HIT_MS, from = center(slot);
      if (!from || t >= 1) return;
      const k = calm.matches ? 0.6 : t;
      for (let tail = 0; tail < 3; tail++) {
        const at = max(0, k - tail * 0.08);
        dot(mix(from.x + 5, target.x, at), mix(from.y, target.y, at) - sin(at * PI) * 6, 3 - tail, BOLTS[slot % BOLTS.length]);
      }
    }

    // 魔王鎖定的人：紅色虛線加四個角的準星。
    function lock(from, to, now, wide) {
      const flow = calm.matches ? 0 : (now / 60) % 6, length = Math.hypot(to.x - from.x, to.y - from.y);
      for (let step = flow; step < length - wide; step += 6) dot(mix(from.x, to.x, step / length), mix(from.y, to.y, step / length), 2, '#ff5a4f');
      const r = wide + (calm.matches ? 1 : round(1 + sin(now / 130) * 1.5));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (let i = 0; i < max(3, wide / 3); i++) {
        dot(to.x + sx * (r - i), to.y + sy * r, 2, '#ff5a4f');
        dot(to.x + sx * r, to.y + sy * (r - i), 2, '#ff5a4f');
      }
    }

    const everyone = box => places.map((_, slot) => slot).filter(slot => raid.party[slot] !== '-' && slot !== self).map(center)
      .concat(hero ? [spot(hero, box)] : []).filter(Boolean);

    // 打出去的東西：orb 打中一個人，block 被擋下，wave 是範圍技掃過全班。
    function shoot(shot, now, box, from) {
      const t = calm.matches ? 0.55 : (now - shot.at) / shot.ms;
      if (shot.type === 'wave') {
        const colors = KIND[shot.kind], people = everyone(box), reach = max(1, ...people.map(p => from.x - p.x));
        for (const [i, p] of people.entries()) {
          const u = calm.matches ? 0.5 : (t - (from.x - p.x) / reach * 0.45) / 0.55;
          if (u <= 0 || u >= 1) continue;
          if (shot.soft) { // 全班撐過去了，或護盾擋下：只在頭上閃一道藍光
            for (let a = 0; a <= 10; a++) dot(p.x + cos(PI + a / 10 * PI) * 10, p.y + sin(PI + a / 10 * PI) * 12 + 2, 2, u < 0.7 ? '#8fdcff' : '#4c87a0');
            continue;
          }
          const big = sin(u * PI);
          for (let n = 0; n < 9; n++) {
            const wobble = noise(i * 13 + n);
            if (shot.kind === 'fire') dot(p.x + (wobble - 0.5) * 14, p.y + 9 - big * n * 3.2, (4.5 - n * 0.35) * big + 1, colors[min(2, floor(n / 3))]);
            else if (shot.kind === 'ice') dot(p.x + (n % 3 - 1) * 5, mix(p.y - 34, p.y + 8, u) - floor(n / 3) * 5, 3.5 - floor(n / 3) * 0.8, colors[floor(n / 3)]);
            else dot(p.x + (wobble - 0.5) * 22 * u, p.y + (noise(i + n * 7) - 0.5) * 18, 7 * big, colors[1 + n % 2]);
          }
        }
        return;
      }
      const to = shot.mine && hero ? spot(hero, box) : center(shot.slot);
      if (!to) return;
      const stop = shot.type === 'block' ? { x: mix(to.x, from.x, 0.09), y: mix(to.y, from.y, 0.09) } : to;
      const k = min(1, t / 0.45), u = max(0, (t - 0.45) / 0.55), wide = shot.mine ? 2 : 1;
      if (u === 0 || calm.matches) for (let tail = 6; tail >= 0; tail--) {
        const at = k - tail * 0.05;
        if (at > 0) dot(mix(from.x, stop.x, at), mix(from.y, stop.y, at) - sin(at * PI) * 8, (8 - tail) * (0.7 + wide * 0.3), ['#fff3b0', '#ff5a4f', '#a8202a'][min(2, floor(tail / 2))]);
      }
      if (u > 0) {
        if (shot.type === 'block') for (let a = -5; a <= 5; a++) dot(stop.x + cos(a / 5) * 9 * wide - 4, stop.y + sin(a / 5) * 11 * wide, u < 0.6 ? 3 : 2, a % 2 ? '#8fdcff' : '#eafcff');
        for (let i = 0; i < 16; i++) {
          const angle = i / 16 * PI * 2, r = 16 * wide * sqrt(u);
          dot(stop.x + cos(angle) * r, stop.y + sin(angle) * r, 4 * (1 - u) + 1, shot.type === 'block' ? '#8fdcff' : i % 2 ? '#ff5a4f' : '#ffd23f');
        }
      }
    }

    function draw(now) {
      const box = canvas.getBoundingClientRect();
      if (!raid || !box.width) return;
      arrange(box);
      context.clearRect(0, 0, canvas.width, canvas.height);
      const from = spot(boss, box, 0.45);
      const order = places.map((_, slot) => slot).sort((a, b) => places[a].y - places[b].y);
      for (const slot of order) person(slot, now);
      for (const slot of hits.keys()) if (slot !== self) bolt(slot, now, from);
      if (area?.state === 'warn') for (let i = 0; i < 14; i++) { // 魔王集氣
        const u = calm.matches ? 0.4 : (now / 700 + i / 14) % 1, angle = i * 2.4;
        dot(from.x + cos(angle) * 34 * (1 - u), from.y + sin(angle) * 34 * (1 - u), 2 + u * 2.5, KIND[area.kind][i % 3]);
      }
      if (area?.state === 'answer') for (const [i, p] of everyone(box).entries()) for (let n = 0; n < 3; n++) { // 腳邊的火、冰、霧
        const u = calm.matches ? 0.4 : (now / 900 + noise(i * 5 + n)) % 1;
        dot(p.x + (n - 1) * 5, p.y + 9 - u * 9, 3 * (1 - u) + 1, KIND[area.kind][n]);
      }
      if (raid.aim >= 0) {
        const mine = raid.aim === self && hero, to = mine ? spot(hero, box) : center(raid.aim);
        if (to) lock(from, to, now, mine ? round(hero.getBoundingClientRect().width / pixel * 0.36) : 12);
      }
      for (const shot of shots) shoot(shot, now, box, from);
      names();
    }

    // 名字用網頁文字寫，才看得清楚。
    function names() {
      const seen = raid.marks.filter(([slot]) => slot !== self && places[slot]);
      const list = seen.length > NAMES_MAX ? seen.filter(([slot]) => slot === raid.aim) : seen; // 倒下太多人時名字會疊在一起，只留被瞄準的
      while (labels.children.length < list.length) labels.append(document.createElement('span'));
      for (const [i, tag] of [...labels.children].entries()) {
        tag.hidden = i >= list.length;
        if (tag.hidden) continue;
        const [slot, name] = list[i], { x, y } = places[slot];
        if (tag.textContent !== name) tag.textContent = name;
        tag.className = slot === raid.aim ? 'aim' : '';
        tag.style.left = `${round(x * pixel)}px`;
        tag.style.top = `${round((y - (raid.party[slot] === 'x' ? 12 : SHADE_H + 3)) * pixel)}px`;
      }
    }

    function tick(now) {
      frame = 0;
      if (!raid) return;
      if (now - drewAt >= FRAME_MS) {
        drewAt = now;
        for (const [slot, at] of hits) if (now - at >= HIT_MS) hits.delete(slot);
        shots = shots.filter(shot => now - shot.at < shot.ms);
        draw(now);
      }
      if (hits.size || shots.length || area || raid.aim >= 0) frame = requestAnimationFrame(tick);
    }

    // 魔王往前撲一下。
    const lunge = (far, ms) => boss.animate(calm.matches ? [{ scale: '1.1' }, { scale: '1.1' }]
      : [{ translate: '0 0', scale: '1' }, { translate: '10px -6px', scale: '1.04', offset: 0.3 }, { translate: `${-far}px 6px`, scale: '1.12', offset: 0.55 }, { translate: '0 0', scale: '1' }], { duration: ms });

    return {
      // 每次收到新狀態就呼叫。第一次只記下編號，不補播以前的攻擊。
      update(state, me = -1) {
        const now = performance.now(), { last } = state.raid, { lastArea } = state;
        raid = state.raid;
        self = me;
        area = state.area && { kind: state.area.kind, state: state.area.state };
        if (fresh) {
          fresh = false;
          seenLast = last?.id ?? 0;
          seenArea = lastArea?.id ?? 0;
          seenAim = raid.aimId;
        }
        [...raid.party].forEach((mark, slot) => { if (mark === '!' && !hits.has(slot)) hits.set(slot, now); });
        if (raid.aimId > seenAim) { seenAim = raid.aimId; lunge(14, 600); }
        if (last && last.id > seenLast) {
          seenLast = last.id;
          if (last.outcome !== 'canceled') {
            shots.push({ type: last.outcome === 'missed' ? 'orb' : 'block', slot: last.slot, mine: last.slot === self, at: now, ms: ORB_MS });
            lunge(34, 700);
          }
        }
        if (lastArea && lastArea.id > seenArea) {
          seenArea = lastArea.id;
          shots.push({ type: 'wave', kind: lastArea.kind, soft: lastArea.passed || lastArea.outcome === 'shielded', at: now, ms: WAVE_MS });
          lunge(26, 800);
        }
        drewAt = 0; // 靜止時也要把新狀態畫出來
        frame ||= requestAnimationFrame(tick);
      },
      reset() {
        cancelAnimationFrame(frame);
        Object.assign(canvas, { width: 1, height: 1 });
        labels.replaceChildren();
        hits.clear();
        raid = null; frame = 0; shots = []; fresh = true; size = '';
      },
    };
  };
})();
