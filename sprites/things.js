// 生活用品、家具、玩具和幾個抽象字（藝術、音樂、遊戲、電子郵件）。
{
  const within = (v, a, b) => v >= a && v <= b;
  // 點到線段的距離，用來畫棍子、線、指針
  const near = (x, y, z, ax, ay, az, bx, by, bz) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t);
  };

  Object.assign(SPRITES, {
    box: {
      size: [27, 23, 20],
      at(x, y, z) {
        const card = '#d3a262', inner = '#a8773f', tape = '#f3e3ae';
        const ax = abs(x), ay = abs(y);
        if (z <= 13 && ax <= 8 && ay <= 7) {
          if (z < 2) return inner;
          if (ax < 7 && ay < 6) return null;
          const out = ax >= 8 || ay >= 7;
          if (!out) return inner;
          if (ay >= 7 && ax <= 2) return tape;
          return z === 13 ? '#b4854a' : card;
        }
        if (within(z, 13, 19) && ay <= 7 && abs(ax - 8 - (z - 13) * 0.8) <= 0.8) return '#c08f50';
        if (within(z, 13, 19) && ax <= 7 && abs(y + 7 + (z - 13) * 0.4) <= 0.8) return ax <= 2 ? tape : '#c08f50';
        if (within(y, 7, 11) && ax <= 7 && abs(z - 13 + (y - 7) * 0.7) <= 0.8) return ax <= 2 ? tape : '#dfb374';
        return null;
      },
    },

    gift: {
      size: [23, 23, 27],
      at(x, y, z) {
        const ax = abs(x), ay = abs(y), ribbon = '#ffd23f', edge = '#f0ae1e';
        if (z <= 17) {
          const half = z >= 13 ? 9 : 8; // 上面是盒蓋
          if (ax > half || ay > half) return null;
          if (ax <= 2 || ay <= 2) return ribbon;
          if (z === 13) return '#b92c3a';
          return (ax === 5 || ax === 6) && z % 5 === 2 ? '#ff9a9a' : '#e5404a';
        }
        if (inBall(x, y, z, 0, 0, 19, 2.6, 2.6, 2.4)) return edge;
        // 兩個大圈的蝴蝶結
        const u = ax - 5.2, v = z - 21.3 - (ax - 5) * 0.25;
        const loop = hypot(u / 5, v / 4.2);
        if (ay <= 2.5 && loop <= 1 && loop > 0.48) return ay <= 0.5 ? edge : ribbon;
        if (z === 18 && within(ax, 2, 9) && abs(ay - ax * 0.7) <= 1.2) return edge; // 垂下來的緞帶頭
        return null;
      },
    },

    eraser: {
      size: [29, 13, 14],
      at(x, y, z) {
        const ay = abs(y);
        if (x <= 3) { // 紙套比橡皮大一圈
          if (x < -12 || ay > 6 || z > 13) return x >= -14 && ay <= 5 && within(z, 1, 12) ? '#f7f3ea' : null;
          if (x === 3 || x === -12) return '#1f4fa8';
          if (within(z, 5, 8) || within(x, -6, -3) && z === 13) return '#ffffff';
          return '#2f6fe0';
        }
        if (ay > 5 || !within(z, 1, 12)) return null;
        if (x > 8 && z > 6 && hypot(x - 8, z - 6) > 6.4) return null; // 擦到磨圓的那一角
        if (x > 8 && z < 4 && hypot(x - 8, z - 4) > 6.2) return null;
        return x > 11 || x > 9 && z > 9 ? '#c9c6c4' : '#f7f3ea';
      },
    },

    ruler: {
      size: [11, 3, 30],
      at(x, y, z) {
        const X = y >= 0 ? x : -x; // 正反兩面的刻度都從左邊開始
        if (hypot(x - 1.5, z - 26) < 1.6) return null;
        if (z === 0 || z === 29 || abs(x) === 5) return '#e9a917';
        const long = z % 8 === 2 ? 6 : z % 8 === 6 ? 4 : 2;
        if (abs(y) === 1 && z % 2 === 0 && z > 1 && z < 27 && X <= -5 + long && !(z > 23 && X > -1)) return '#3f3218';
        return '#ffd940';
      },
    },

    door: {
      size: [21, 15, 29],
      at(x, y, z) {
        if (z === 0 && within(y, -2, 6) && abs(x) <= 10) return abs(y) <= 2 ? '#8d95a5' : null;
        const frame = abs(y) <= 2 && (within(abs(x), 8, 10) || z >= 26 && abs(x) <= 10);
        if (frame) return abs(x) === 8 || z === 26 ? '#cfc6b0' : '#f2ecdc';
        // 門板以左邊為軸往外打開一點
        const c = 0.87, s = 0.49;
        const u = (x + 7) * c + y * s, v = -(x + 7) * s + y * c;
        if (within(u, 0, 15) && abs(v) <= 1.1 && within(z, 1, 25)) {
          if (hypot(u - 12.3, z - 12) < 1.7 && abs(v) > 0.3) return '#ffd23f';
          const panel = within(u, 2.5, 9.5) && (within(z, 4, 10) || within(z, 15, 22));
          if (panel) return u < 3.5 || u > 8.5 || z === 4 || z === 10 || z === 15 || z === 22 ? '#7e451f' : '#c67c40';
          return '#a86131';
        }
        return null;
      },
    },

    desk: {
      size: [29, 15, 28],
      at(x, y, z) {
        const wood = '#c98a4b', dark = '#9a6030', ay = abs(y);
        if (within(z, 11, 13)) return abs(x) <= 14 && ay <= 7 ? (z === 13 ? '#e0a866' : dark) : null;
        if (z < 11) {
          if (within(x, 3, 13) && ay <= 6) { // 右邊三層抽屜
            if (y === 6) {
              if (z === 3 || z === 7 || x === 3 || x === 13) return dark;
              if (within(x, 6, 10) && z % 4 === 1) return '#ffe08a';
            }
            return wood;
          }
          return within(x, -13, -11) && within(ay, 4, 6) ? dark : null;
        }
        // 檯燈：燈桿往上彎，燈罩掛在前端
        if (z === 14 && hypot(x + 10, y) <= 3.6) return '#8d95a5';
        if (near(x, y, z, -11, 0, 14, -11, 0, 26) < 0.9 || near(x, y, z, -11, 0, 26, -6, 1, 26) < 0.9) return '#c9ced8';
        if (within(z, 20, 25)) {
          const shade = hypot(x + 5, y - 1);
          if (shade <= 1.6 + (25 - z) * 0.75) return z === 20 ? '#fffbe0' : '#ffcf33';
        }
        // 桌上的書
        if (within(x, 3, 11) && within(y, -4, 3)) {
          if (z === 14) return '#3778c8';
          if (z === 15) return '#f7f0dc';
          if (z === 16) return '#e5483f';
        }
        return null;
      },
    },

    table: { // 長桌，鋪一條桌旗
      size: [29, 19, 18],
      at(x, y, z) {
        const ax = abs(x), ay = abs(y);
        const cloth = ax <= 4 ? (ax <= 2 ? '#e5483f' : '#fff3e0') : null;
        if (cloth && (z === 17 && ay <= 9 || ay === 9 && within(z, 13, 16))) return cloth;
        if (within(z, 15, 16)) return ax <= 14 && ay <= 8 ? (z === 16 ? '#e3a35f' : '#a86c33') : null;
        if (within(z, 13, 14) && ax <= 12 && ay <= 6) return ax >= 11 || ay >= 5 ? '#9a6030' : null;
        return z < 15 && within(ax, 11, 13) && within(ay, 5, 7) ? '#b9793f' : null;
      },
    },

    fan: {
      size: [23, 13, 30],
      at(x, y, z) {
        const Z = z - 18, r = hypot(x, Z);
        if (z <= 2) {
          if (hypot(x / 9, y / 6) > 1) return null;
          return z === 2 && y >= 3 && abs(x % 4) < 1 && abs(x) < 6 ? (x ? '#ffffff' : '#ef5b4c') : '#4f8fe0';
        }
        if (z < 12 && hypot(x, y + 2) <= 1.8) return '#c9ced8';
        if (inBall(x, y, z, 0, -3, 18, 4, 3.5, 4)) return '#4f8fe0'; // 馬達
        if (r <= 11.2 && y >= 1 && y <= 5) {
          if (y >= 4 && r <= 2.6) return '#4f8fe0';
          // 外圈、前面的鐵絲
          if (r > 9.6) return y === 1 || y >= 4 ? '#f2f5fa' : (slice(x, Z, 24) % 2 ? '#c9ced8' : null);
          if (y === 5 && (abs(x) < 0.5 || abs(Z) < 0.5)) return '#eef2f8';
          if (y === 2 || y === 3) {
            const turn = ((atan2(Z, x) - r * 0.13) / (2 * PI) * 3 + 6) % 1; // 扇葉稍微扭一下
            return turn < 0.56 ? '#35b4ea' : null;
          }
        }
        return null;
      },
    },

    kite: { // 斜斜飛起來，尾巴拖到地上
      size: [27, 3, 29],
      at(x, y, z) {
        const X = x - 2, Z = z - 19;
        const u = X * 0.45 + Z * 0.89, v = X * 0.89 - Z * 0.45; // u 沿著中間的骨架
        const inside = abs(v) / 11 + abs(u) / (u > 0 ? 9.5 : 12);
        if (inside <= 1) {
          const stick = abs(u) < 0.7 || abs(v) < 0.7;
          if (abs(y) === 1) return stick ? '#7a4e26' : null;
          if (inside > 0.86) return '#ffffff';
          return u > 0 ? (v < 0 ? '#ef4c4c' : '#ffd23f') : (v < 0 ? '#38a8e8' : '#57c25b');
        }
        if (u > -11 || z > 11 || y !== 0) return null;
        const wave = t => -3 - (10 - t) * 0.85 + Math.sin((10 - t) * 0.8) * 1.6;
        for (const [at, color] of [[6, '#ff7fb0'], [1, '#ffd23f']]) {
          const dx = abs(x - floor(wave(at) + 0.5));
          if (dx <= 3 && abs(z - at) <= 0.2 + dx * 0.6) return color;
        }
        return abs(x - wave(z)) <= 0.9 ? '#e8edf5' : null;
      },
    },

    marker: { // 斜斜拿著畫線，筆蓋套在筆尾
      size: [29, 11, 27],
      at(x, y, z) {
        const ink = '#2f6fe0', deep = '#1f4fa8';
        if (z <= 1 && x >= -14 && x <= 11 && abs(y - 2.6 * Math.sin((x + 10) * 0.45)) <= 1.5 && (z === 0 || x <= -8)) return ink;
        const d = 0.707;
        const t = (x + 10 + z - 1) * d; // 沿著筆身的距離
        const r = hypot((x + 10 - z + 1) * d, y);
        if (t < 0 || t > 31) return null;
        if (t < 5) return r <= 0.8 + t * 0.4 ? deep : null;
        if (t < 8) return r <= 2.8 ? '#aeb4c2' : null;
        if (t < 19) return r > 3.9 ? null : within(t, 11, 16) ? '#8fb8ff' : '#f2f0ea';
        // 筆蓋上的夾子
        if (within(t, 19, 29) && y === 5 && abs((x + 10 - z + 1) * d) <= 1) return '#dfe5ee';
        return r > (t < 21 ? 5.2 : 4.6) ? null : t < 21 ? deep : ink;
      },
    },

    "o'clock": { swing: true, // 雙鈴鬧鐘，三點整
      size: [27, 11, 29],
      at(x, y, z) {
        const Z = z - 13, r = hypot(x, Z);
        if (abs(y) <= 4) {
          if (r <= 11.5) {
            if (y === 4) {
              if (r > 9.6) return '#ef5b4c';
              if (hypot(x, Z) < 1.6) return '#ef5b4c';
              if (abs(x) <= 0.5 && within(Z, 0, 8) || abs(Z) <= 1 && within(x, 0, 5)) return '#2b2e3a';
              const tick = abs(x) <= 0.5 && abs(Z) > 8 || abs(Z) <= 0.5 && abs(x) > 7;
              const small = r > 8 && abs(abs(atan2(Z, x)) % (PI / 6) - PI / 12) > 0.2;
              return tick || small ? '#6d7587' : '#fffdf2';
            }
            return r > 9.6 || y === -4 ? '#ef5b4c' : '#c63d36';
          }
        }
        // 兩個鈴鐺、中間的小槌子、兩隻腳
        const bell = hypot(abs(x) - 7.5, (Z - 10.3) * 1.15);
        if (bell <= 5 && Z - 10.3 >= (abs(x) - 7.5) * -0.8 - 0.5 && abs(y) <= 3) return '#ffd23f';
        if (abs(x) <= 0.5 && abs(y) <= 1 && within(z, 24, 28) || abs(x) <= 2 && abs(y) <= 1 && z >= 27) return '#c9ced8';
        if (abs(y) <= 2 && near(x, 0, z, x < 0 ? -9 : 9, 0, 0, x < 0 ? -6 : 6, 0, 5) <= 1.5) return '#ffd23f';
        return null;
      },
    },

    window: {
      size: [27, 9, 28],
      at(x, y, z) {
        const ax = abs(x);
        // 花台和小花
        if (z <= 3) return ax <= 11 && within(y, -1, 4) ? (z === 3 ? '#8a5230' : '#b9693f') : null;
        if (within(z, 4, 6) && within(y, 1, 4) && ax <= 10) {
          for (const [at, petal] of [[-8, '#ff6b9d'], [-4, '#ffd23f'], [0, '#ef4c4c'], [4, '#ffd23f'], [8, '#ff6b9d']]) {
            if (hypot(x - at, z - 5.3, y - 3) <= 1.8) return petal;
          }
          if (y <= 3) return '#4c9850';
        }
        // 窗簾掛在前面，中間收起來
        const drape = 2.2 + abs(z - 13) * 0.3;
        if (within(y, 1, 2) && within(z, 7, 25) && ax >= 11.5 - drape && ax <= 11.5) return z === 13 ? '#ffd23f' : x % 2 ? '#f2778c' : '#e85a73';
        if (z >= 26) return ax <= 13 && within(y, 0, 2) ? '#9a6030' : null;
        if (abs(y) > 1 || ax > 11 || z < 5) return null;
        if (ax > 9 || z <= 6 || z >= 24 || ax < 1 || abs(z - 15) < 1) return '#f4efe2';
        if (y !== 0) return null;
        if (inBall(x, 0, z, -5, 0, 19, 2.6, 1, 1.8) || inBall(x, 0, z, -3, 0, 20, 2.2, 1, 2.2) || inBall(x, 0, z, 5, 0, 11, 3, 1, 1.6)) return '#ffffff';
        return z > 15 ? '#62c0ee' : '#93d8f5';
      },
    },

    'yo-yo': {
      size: [21, 21, 30],
      at(x, y, z) {
        // 圓盤的軸斜一點，開場時同時看得到盤面和中間的線軸
        const c = 0.45, k = 0.89;
        const a = x * c + y * k, b = x * k - y * c, Z = z - 7.5; // a 沿著軸，b 橫向
        const r = hypot(b, Z);
        if (within(abs(a), 2.2, 5.4) && r <= (abs(a) > 4.4 ? 6.4 : 7.8)) {
          if (abs(a) > 4.4) {
            const turn = atan2(Z, b);
            return r < 1.8 ? '#ffffff' : r < 2.8 + 2.4 * abs(Math.cos(turn * 2.5)) ? '#ffd23f' : '#e5383b';
          }
          return abs(a) < 3.3 ? '#8f1b26' : '#e5383b';
        }
        if (abs(a) < 2.2 && r <= 5) return '#f4f0e4'; // 纏在中間的線
        // 線和指環
        const ring = hypot(x, z - 25);
        if (abs(y) <= 1 && ring <= 4.6 && ring > 3) return '#ffd23f';
        return near(x, y, z, 0, 0, 11, 0, 0, 21) < 0.8 ? '#f4f0e4' : null;
      },
    },

    piano: { swing: true,
      size: [29, 19, 23],
      at(x, y, z) {
        const ax = abs(x), body = '#7d3b2a', dark = '#5e2a1f', gold = '#f0bd4f';
        // 琴椅
        if (within(y, 6, 9)) {
          if (within(z, 4, 5)) return ax <= 7 ? (z === 5 ? '#e5484f' : dark) : null;
          return z < 4 && within(ax, 5, 6) && (y === 6 || y === 9) ? dark : null;
        }
        // 琴身
        if (within(y, -8, -3) && ax <= 14) {
          if (z >= 21) return '#9a4c34';
          if (ax >= 13) return dark;
          if (y === -3 && within(z, 15, 19) && ax <= 7) { // 譜架上的樂譜
            return z % 2 && ax >= 1 && ax <= 6 ? '#8d95a5' : '#fdf8ea';
          }
          if (y === -3 && (z === 13 || z === 14) && ax <= 9) return gold;
          if (y === -3 && z < 6 && ax <= 4) return z < 3 && x % 3 === 0 ? gold : dark; // 踏板
          return body;
        }
        // 鍵盤往前突出
        if (within(y, -2, 3)) {
          if (within(ax, 13, 14)) return z <= 13 && (z >= 9 || y >= 1) ? dark : null;
          if (ax > 14) return null;
          if (z === 9) return dark;
          if (z === 10) return y === 3 ? (x % 2 ? '#e4e4e4' : '#ffffff') : x % 2 ? '#dfe2ea' : '#ffffff';
          // 黑鍵照兩個、三個一組排
          if (z === 11 && y <= 0) return [0, 1, 3, 4, 5].includes((floor((x + 12) / 2) % 7 + 7) % 7) && (x + 12) % 2 === 0 && ax < 12 ? '#252733' : null;
        }
        return null;
      },
    },

    money: {
      size: [27, 19, 20],
      at(x, y, z) {
        const coin = '#f5c02e', shine = '#ffe27a', deep = '#d49a12';
        // 一疊鈔票，中間綁紙條
        if (within(x, -13, 7) && within(y, -9, 1) && z <= 9) {
          if (within(x, -5, -1)) return '#fdf3d6';
          if (z === 9) {
            const oval = hypot((x - 2.5) / 3, (y + 4) / 3);
            if (x === -12 || x === 6 || y === -8 || y === 0) return '#d9f2c4';
            return oval <= 1 || hypot((x + 8.5) / 2.5, (y + 4) / 3) <= 1 ? '#d9f2c4' : '#63b85a';
          }
          return z % 3 === 2 ? '#d9f2c4' : '#4c9a48';
        }
        // 立著的大金幣，上面有錢的符號
        const Z = z - 9, X = x - 5.5, r = hypot(X, Z);
        if (within(y, 3, 6) && r <= 9.4) {
          if (y === 3 || y === 4 || r > 7.4) return r > 7.4 ? deep : coin;
          const mark = abs(X) <= 0.6 && abs(Z) <= 6
            || [4, 0, -4].some(at => abs(Z - at) <= 0.6 && abs(X) <= 2.6)
            || abs(X + 2.5) <= 0.6 && within(Z, 0, 4) || abs(X - 2.5) <= 0.6 && within(Z, -4, 0);
          return mark ? '#8a5a08' : shine;
        }
        // 左前方兩小疊銅板
        for (const [cx, cy, top] of [[-9, 5, 6], [-4, 6.5, 3]]) {
          if (hypot(x - cx, y - cy) <= 3.3 && z <= top) return z % 2 ? coin : z === top ? shine : deep;
        }
        return null;
      },
    },

    card: { swing: true, // 打開一半立著的卡片
      size: [23, 17, 25],
      at(x, y, z) {
        if (z > 24) return null;
        const trim = (u, len) => u < 1.5 || u > len - 1.5 || z < 2 || z > 22 ? '#f2778c' : '#fff6e0';
        const red = (X, Z) => (X * X + Z * Z - 1) ** 3 - X * X * Z * Z * Z <= 0;
        const u = x + 11;
        if (within(y, 5, 7) && within(u, 0, 21)) { // 封面
          return y === 7 && red((u - 10.5) / 6.2, (z - 11.5) / 6.2) ? '#e5383b' : trim(u, 21);
        }
        // 封底往後斜 45 度，紙面才不會有一條一條的陰影
        const t = (u + 6 - y) * 0.707, v = (u + y - 6) * 0.707;
        if (!within(t, 0, 19) || abs(v) > 1.2) return null;
        return trim(t, 19);
      },
    },

    email: { // 筆電螢幕上一封大信
      size: [27, 21, 22],
      at(x, y, z) {
        const ax = abs(x);
        // 信封：框線加上往中間折的封蓋
        const envelope = (Z, w, h) => {
          if (ax > w || abs(Z) > h) return null;
          const flap = abs(Z - (ax * h * 1.15 / w - h * 0.15)) <= 0.8;
          return flap || ax > w - 1 || abs(Z) > h - 1 ? '#e8902a' : '#fff8e4';
        };
        if (z <= 2) {
          if (ax > 13 || !within(y, -7, 10)) return null;
          if (z < 2) return '#aeb4c2';
          if (within(y, -4, 3) && ax <= 11) return x % 2 && y % 2 ? '#e8ecf4' : '#5d6478';
          return within(y, 5, 8) && ax <= 4 ? '#8d95a5' : '#c9ced8';
        }
        if (!within(y, -9, -7) || ax > 13 || z > 21) return null;
        if (y === -9) return envelope(z - 12, 5, 3.5) || '#c9ced8';
        if (ax > 11.5 || z < 4 || z > 19.5) return '#444a5c';
        return y === -7 && envelope(z - 11.5, 8.5, 5.5) || '#4fb3ee';
      },
    },

    ring: {
      size: [23, 7, 30],
      at(x, y, z) {
        const Z = z - 9, gold = hypot(hypot(x, Z) - 7.3, y);
        if (gold <= 2.3) return x < 0 && abs(x + Z) < 2 ? '#ffe58a' : '#f5bd2c';
        const ax = abs(x);
        // 大鑽石做成薄薄的寶石外形，正面才看得出上平下尖
        const half = z <= 25 ? (z - 17) * 1.05 : 8.4 - (z - 25) * 1.3;
        if (z < 18 || z > 28 || ax > half || abs(y) > 2) return null;
        if (z === 25 || z === 28) return '#ffffff';
        if (z > 25) return ax <= 2 ? '#e9fbff' : '#7fd9f5';
        const cut = ax / half;
        return cut < 0.34 ? '#d6f7ff' : cut < 0.7 ? '#8fe4f7' : '#45bfe8';
      },
    },

    'glass (glasses)': { // 後面一杯水，前面一副眼鏡
      size: [29, 19, 23],
      at(x, y, z) {
        // 眼鏡
        const ax = abs(x), lens = hypot(ax - 7.5, z - 5.5);
        if (within(y, 6, 7)) {
          if (lens <= 5.8 && lens > 3.9) return '#f26a2e';
          if (z >= 6 && z <= 7 && ax < 2.5) return '#f26a2e';
          if (lens <= 3.9 && (abs(x - z + (x > 0 ? -2 : 13)) < 1) && z > 5) return '#e8fbff'; // 鏡片反光
        }
        if (ax >= 13 && ax <= 14 && within(z, 6, 7) && within(y, -4, 7)) return '#c94f1c'; // 鏡腳
        if (ax >= 13 && ax <= 14 && within(z, 3, 5) && within(y, -5, -4)) return '#c94f1c';
        // 玻璃杯
        const r = hypot(x, y + 2.5), wall = 6.4;
        if (r > wall) return null;
        if (z <= 1) return '#d9f6ff';
        const rim = r > wall - 2;
        if (!rim) return z === 13 ? '#4fb8ea' : null; // 水面
        if (z === 22) return '#ffffff';
        if (within(x, -4, -3) && y > -2 && within(z, 4, 19)) return '#ffffff';
        return z <= 13 ? '#5cc4ee' : '#c4ecf6';
      },
    },

    game: { // 遊戲手把，兩面都有按鍵
      size: [29, 7, 21],
      at(x, y, z) {
        const ax = abs(x), ay = abs(y);
        const pad = ax <= 9 && within(z, 7, 18) || hypot(ax - 8.5, z - 13) <= 6
          || near(ax, 0, z, 8, 0, 11, 11, 0, 3.4) <= 3.6;
        const shoulder = within(ax, 5, 10) && within(z, 19, 20);
        if (shoulder) return ay <= 1 ? '#c9ced8' : null;
        if (!pad) return null;
        const X = y > 0 ? x : -x; // 從背面看也是十字鍵在左邊
        if (ay === 3) { // 浮出來的按鍵
          if (abs(X + 8) <= 1 && abs(z - 13) <= 3.5 || abs(z - 13) <= 1 && abs(X + 8) <= 3.5) return '#2b2e3a';
          for (const [bx, bz, color] of [[8, 16, '#ffd23f'], [8, 10, '#57c25b'], [5, 13, '#38a8e8'], [11, 13, '#ef4c4c']]) {
            if (hypot(X - bx, z - bz) <= 1.6) return color;
          }
          if (abs(abs(X) - 3) <= 1.6 && abs(z - 9) <= 1.6 && hypot(abs(X) - 3, z - 9) <= 1.8) return '#4a3c78';
          return abs(X) <= 1.6 && z === 15 ? '#e8e4f8' : null;
        }
        return ay === 2 ? '#a58be6' : '#7e62c8';
      },
    },

    music: { // 兩個連在一起的音符
      size: [27, 9, 29],
      at(x, y, z) {
        const ay = abs(y), pink = '#ff5fa2', deep = '#d93a80';
        for (const [cx, cz] of [[-8, 4], [6.5, 7]]) { // 斜斜的圓符頭
          const X = x - cx, Z = z - cz;
          const u = X * 0.9 + Z * 0.43, v = Z * 0.9 - X * 0.43;
          if (hypot(u / 5.6, v / 4, y / 4.3) <= 1) return pink;
        }
        if (ay > 1.5) return null;
        if (within(x, -5, -3) && within(z, 4, 24) || within(x, 10, 12) && within(z, 7, 27)) return pink;
        const low = 20 + (x + 5) * 0.2;
        return within(x, -5, 12) && z >= low && z <= low + 5 ? (z <= low + 1 ? deep : pink) : null;
      },
    },

    art: { swing: true, // 畫架上的一幅風景畫
      size: [27, 17, 30],
      at(x, y, z) {
        const ax = abs(x), wood = '#c58a4e';
        // 三支腳
        if (near(ax, y, z, 2, 0, 29, 11, 3, 0) <= 1.1 || near(x, y, z, 0, -1, 27, 0, -7, 0) <= 1.1) return wood;
        if (within(z, 7, 8) && ax <= 12 && within(y, 2, 6)) return '#9a6030';
        if (within(y, 3, 4) && ax <= 12 && within(z, 9, 26)) {
          if (ax > 10.5 || z < 10.5 || z > 24.5) return '#ffc83d'; // 畫框
          if (y === 3) return '#efe6d2';
          // 畫的內容：太陽、兩座山、草地小花
          if (hypot(x - 5.5, z - 21) <= 2.6) return '#ff5a3c';
          if (z <= 13) return hypot(x + 6, z - 12) <= 1.2 || hypot(x - 1, z - 11.5) <= 1.2 || hypot(x - 7, z - 12.5) <= 1.2 ? '#ff7fc0' : '#4caf50';
          if (z - 13 <= 8 - abs(x + 4) * 1.1) return z >= 19 ? '#ffffff' : '#8e5cc4';
          if (z - 13 <= 5.5 - abs(x - 4) * 0.9) return '#2f7fd0';
          return '#8fd8fa';
        }
        return null;
      },
    },
  });
}
