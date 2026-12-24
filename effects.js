// 攻擊特效：玩家的八種魔法，和怪物的爪擊。全部用小方塊畫，和 2.5D 圖同一種感覺。
// 每種特效給 draw(p, t, { from, to, size })：
//   t 從 0 到 1；前面 FLY 這段飛過去，後面打中散開
//   from、to 是出手和打中的位置，size 是大小倍數
//   p.dot(x, y, 邊長, 顏色)、p.line(x1, y1, x2, y2, 粗細, 顏色)
// 電腦關掉動畫效果時，只停在 STILL 這一刻（特效可以用 still 另外指定），所以那一刻要同時看得到飛行路線和打中的樣子。

const FX_PIXEL = 3;       // 特效一點放大幾倍
const FLY = 0.35;
const STILL = 0.55;
const FX_TIME = 480;      // 一次攻擊幾毫秒
const FX_MAX = 6;         // 打字很快時，同時最多畫幾個

const { cos, sin, min, round } = Math;
const TURN = Math.PI * 2;
const mix = (a, b, k) => a + (b - a) * k;
const noise = n => Math.abs(sin(n * 127.1 + 3.7) * 43758.5453) % 1; // 固定的亂數，每次畫都一樣
const flight = t => min(1, t / FLY);
const impact = t => max(0, (t - FLY) / (1 - FLY));

// 從打中的地方往外散開的小方塊
function burst(p, u, { to, size }, count, reach, colors, drop = 0) {
  if (u <= 0) return;
  for (let i = 0; i < count; i++) {
    const angle = (i + noise(i)) / count * TURN, r = reach * size * sqrt(u) * (0.5 + noise(i + 40) * 0.6);
    p.dot(to.x + cos(angle) * r, to.y + sin(angle) * r + drop * u * u, (4.5 * (1 - u) + 1) * size, colors[i % colors.length]);
  }
}

const EFFECTS = [
  {
    name: '火球',
    draw(p, t, shot) {
      const { from, to, size } = shot, k = flight(t);
      if (t < 0.7) for (let i = 13; i >= 0; i--) {
        const back = k - i * 0.055;
        if (back < 0) continue;
        p.dot(mix(from.x, to.x, back), mix(from.y, to.y, back) + sin(i * 2.4) * i * 0.35, (9 - i * 0.55) * size, ['#fff3b0', '#ffd23f', '#ff9a2e', '#f2552c', '#a8322a'][min(4, floor(i / 2.6))]);
      }
      burst(p, impact(t), shot, 22, 26, ['#ffd23f', '#ff9a2e', '#f2552c']);
    },
  },
  {
    name: '冰錐',
    draw(p, t, shot) {
      const { from, to, size } = shot, k = flight(t), u = impact(t);
      if (t < 0.7) for (const [row, dy] of [[0, -11], [1, 0], [2, 11]]) {
        const at = max(0, k - row * 0.06), x = mix(from.x, to.x, at), y = mix(from.y, to.y, at) + dy * size;
        p.line(x - 13 * size, y, x, y, 4 * size, '#5fc8f0');
        p.line(x - 9 * size, y, x + 5 * size, y, 2 * size, '#eafcff');
      }
      if (u > 0) for (let arm = 0; arm < 6; arm++) { // 雪花
        const angle = arm / 6 * TURN + 0.26, r = 24 * size * sqrt(u);
        const x = to.x + cos(angle) * r, y = to.y + sin(angle) * r;
        p.line(to.x, to.y, x, y, 2.4 * (1.2 - u) * size + 1, arm % 2 ? '#aee9ff' : '#eafcff');
        for (const side of [-0.7, 0.7]) p.line(mix(to.x, x, 0.6), mix(to.y, y, 0.6), mix(to.x, x, 0.6) + cos(angle + side) * r * 0.32, mix(to.y, y, 0.6) + sin(angle + side) * r * 0.32, 1.5 * size, '#5fc8f0');
      }
    },
  },
  {
    name: '閃電',
    draw(p, t, shot) {
      const { from, to, size } = shot, k = flight(t);
      if (t < 0.75) for (const [thick, color] of [[5, '#f0a63c'], [3, '#ffe45c'], [1.4, '#ffffff']]) {
        let x = from.x, y = from.y;
        for (let i = 1; i <= 9; i++) {
          if (i / 9 > k + 0.01) break;
          const nextX = mix(from.x, to.x, i / 9), nextY = mix(from.y, to.y, i / 9) + (i === 9 ? 0 : (i % 2 ? -1 : 1) * (6 + noise(i) * 9) * size);
          p.line(x, y, nextX, nextY, thick * size, color);
          x = nextX; y = nextY;
        }
      }
      burst(p, impact(t), shot, 14, 28, ['#ffe45c', '#ffffff', '#f0a63c']);
    },
  },
  {
    name: '流星',
    still: 0.42,
    draw(p, t, shot) {
      const { from, to, size } = shot, colors = ['#ffe45c', '#ff8fc0', '#8fd6ff', '#c9f36b', '#ffb347'];
      colors.forEach((color, i) => {
        const k = min(1, max(0, t / FLY - i * 0.12)), lift = (i - 2) * 13 - 12;
        if (t > 0.72 || k === 0) return;
        for (let tail = 5; tail >= 0; tail--) {
          const at = k - tail * 0.05;
          if (at < 0) continue;
          const x = mix(from.x, to.x, at), y = mix(from.y, to.y, at) + sin(at * Math.PI) * lift * size;
          if (tail) p.dot(x, y, (3 - tail * 0.4) * size, color);
          else { p.dot(x, y, 3.4 * size, '#fff'); p.line(x - 5 * size, y, x + 5 * size, y, 1.8 * size, color); p.line(x, y - 5 * size, x, y + 5 * size, 1.8 * size, color); }
        }
      });
      burst(p, impact(t), shot, 20, 27, colors);
    },
  },
  {
    name: '水柱',
    draw(p, t, shot) {
      const { from, to, size } = shot, k = flight(t), tail = max(0, (t - 0.6) / 0.4);
      for (let i = 0; i <= 26; i++) {
        const at = i / 26;
        if (at > k || at < tail) continue;
        const x = mix(from.x, to.x, at), y = mix(from.y, to.y, at), wave = sin(at * 11 - t * 14) * 4 * size;
        p.dot(x, y + wave, 7 * size, '#2f8fe0');
        p.dot(x, y + wave - 1, 4 * size, '#7fd0ff');
        if (i % 4 === 0) p.dot(x, y - wave * 1.8, 2.4 * size, '#e6f8ff');
      }
      burst(p, impact(t), shot, 20, 27, ['#7fd0ff', '#2f8fe0', '#e6f8ff'], 16);
    },
  },
  {
    name: '葉刃',
    draw(p, t, shot) {
      const { from, to, size } = shot, k = flight(t), u = impact(t), colors = ['#6fcf4c', '#3b9a4e', '#c9f36b'];
      const leaf = (x, y, angle, color) => {
        p.line(x - cos(angle) * 4 * size, y - sin(angle) * 4 * size, x + cos(angle) * 4 * size, y + sin(angle) * 4 * size, 3.2 * size, color);
        p.dot(x, y, 1.4 * size, '#f2ffd0');
      };
      if (t < 0.66) for (let i = 0; i < 9; i++) {
        const at = k - i * 0.07;
        if (at > 0) leaf(mix(from.x, to.x, at), mix(from.y, to.y, at) + sin(at * 13) * 10 * size, at * 14, colors[i % 3]);
      }
      if (u > 0 && u < 0.95) for (let i = 0; i < 10; i++) { // 繞著對手轉
        const angle = i / 10 * TURN + u * 5, r = (13 + u * 15) * size;
        leaf(to.x + cos(angle) * r, to.y + sin(angle) * r * 0.75, angle + 1.6, colors[i % 3]);
      }
    },
  },
  {
    name: '音波',
    still: 0.7,
    draw(p, t, shot) {
      const { from, to, size } = shot, u = impact(t), colors = ['#ff8fc0', '#c9f36b', '#8fd6ff', '#ffd23f'];
      if (t < 0.72) colors.forEach((color, i) => {
        const at = min(1, t / FLY * 1.15) - i * 0.2;
        if (at <= 0) return;
        const x = mix(from.x, to.x, at), y = mix(from.y, to.y, at) + sin(at * 9 + i) * 9 * size;
        p.dot(x, y + 4 * size, 5 * size, color); // 音符
        p.line(x + 2.4 * size, y + 4 * size, x + 2.4 * size, y - 7 * size, 1.6 * size, color);
        p.line(x + 2.4 * size, y - 7 * size, x + 7 * size, y - 4 * size, 2 * size, color);
      });
      if (u > 0) for (let ring = 0; ring < 3; ring++) {
        const r = (u - ring * 0.16) * 36 * size;
        if (r > 2) for (let i = 0; i < 26; i++) p.dot(to.x + cos(i / 26 * TURN) * r, to.y + sin(i / 26 * TURN) * r * 0.85, (3 - u * 1.6) * size, colors[ring]);
      }
    },
  },
  {
    name: '彩虹',
    draw(p, t, shot) {
      const { from, to, size } = shot, k = flight(t), tail = max(0, (t - 0.62) / 0.38);
      ['#f2552c', '#ff9a2e', '#ffe45c', '#6fcf4c', '#3f8fe0', '#9a5fd0'].forEach((color, band) => {
        for (let i = 0; i <= 34; i++) {
          const at = i / 34;
          if (at > k || at < tail) continue;
          p.dot(mix(from.x, to.x, at), mix(from.y, to.y, at) - sin(at * Math.PI) * 24 * size + (band - 2.5) * 2.6 * size, 3 * size, color);
        }
      });
      burst(p, impact(t), shot, 24, 27, ['#f2552c', '#ffe45c', '#6fcf4c', '#3f8fe0', '#ffffff']);
    },
  },
];

// 怪物攻擊玩家：三道爪痕
const CLAW = {
  name: '爪擊',
  draw(p, t, { to, size }) {
    const k = flight(t), fade = 1 - impact(t);
    for (const shift of [-14, 0, 14]) {
      const x = to.x + shift * size, y = to.y, reach = 24 * size;
      for (const [thick, color] of [[6, '#a8202a'], [3.4, '#ff4d4d'], [1.4, '#ffffff']]) {
        p.line(x + reach * 0.5, y - reach, mix(x + reach * 0.5, x - reach * 0.5, k), mix(y - reach, y + reach, k), thick * size * fade + 0.4, color);
      }
    }
    burst(p, impact(t), { to, size }, 16, 30, ['#ff4d4d', '#ffd23f']);
  },
};

// 在 canvas 上播放特效；canvas 蓋在整個對戰區上面。
function createEffects(canvas) {
  const context = canvas.getContext('2d');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let shots = [], frame = 0;

  const pen = {
    dot(x, y, side, color) {
      const s = max(1, round(side));
      context.fillStyle = color;
      context.fillRect(round(x - s / 2), round(y - s / 2), s, s);
    },
    line(x1, y1, x2, y2, thick, color) {
      const steps = max(1, Math.ceil(hypot(x2 - x1, y2 - y1)));
      for (let i = 0; i <= steps; i++) pen.dot(mix(x1, x2, i / steps), mix(y1, y2, i / steps), thick, color);
    },
  };

  function tick(now) {
    shots = shots.filter(shot => now - shot.startedAt < FX_TIME);
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const shot of shots) shot.effect.draw(pen, calm.matches ? shot.effect.still ?? STILL : max(0, now - shot.startedAt) / FX_TIME, shot);
    frame = shots.length ? requestAnimationFrame(tick) : 0;
  }

  const centerOf = (element, box, across) => {
    const part = element.getBoundingClientRect();
    return { x: (part.left + part.width * across - box.left) / FX_PIXEL, y: (part.top + part.height * 0.5 - box.top) / FX_PIXEL };
  };

  return {
    // 從 attacker 打向 target；across 是出手位置在圖片寬度的哪裡
    play(effect, attacker, target, size = 1, across = 0.75) {
      const box = canvas.getBoundingClientRect();
      const width = round(box.width / FX_PIXEL), height = round(box.height / FX_PIXEL);
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      shots = [...shots, { effect, size, from: centerOf(attacker, box, across), to: centerOf(target, box, 0.5), startedAt: performance.now() }].slice(-FX_MAX);
      frame ||= requestAnimationFrame(tick);
    },
  };
}
