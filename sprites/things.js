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

    basketball: { // 橘色球加深色球縫
      size: [27, 27, 27],
      at(x, y, z) {
        const Z = z - 13;
        if (hypot(x, y, Z) > 13.3) return null;
        const side = abs(abs(x) - 6.5 - Z * Z * 0.036) < 0.8; // 兩條往中間彎的弧線
        if (x === 0 || Z === 0 || side) return '#3a1d10';
        return (x * 5 + y * 3 + z * 7 + 600) % 11 === 0 ? '#d9651a' : '#f5811f';
      },
    },

    baseball: { // 白球紅縫線，後面斜放一支球棒
      size: [29, 23, 29],
      at(x, y, z) {
        const X = x + 5.5, Y = y - 2, Z = z - 9;
        if (hypot(X, Y, Z) <= 9.3) {
          // 兩條「) (」形的縫線，旁邊一針一針的短線
          const off = abs(X) - 3 - Z * Z * 0.06;
          const front = abs(Y) > 2;
          if (front && (abs(off) < 0.65 || (Z + 40) % 3 === 0 && abs(off) < 2.2)) return '#d9262f';
          return '#fbf8ee';
        }
        // 球棒：握把在左下、粗的一端在右上
        const a = [5, 1, 1.5], b = [10.5, -1, 25];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const t = max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
        const thick = t < 0.3 ? 1.5 : Math.min(3.6, 1.5 + (t - 0.3) * 5);
        if (hypot(x - a[0] - dx * t, y - a[1], z - a[2] - dz * t) <= thick) return t < 0.3 ? (floor(t * 30) % 2 ? '#2b2e3a' : '#555c70') : '#d99a4e';
        return hypot(x - a[0], y - a[1], z - a[2]) <= 2.4 ? '#8a5a2a' : null;
      },
    },

    map: { swing: true, // 摺過又攤開的地圖：藍色河、紅色虛線路線、大頭針
      size: [29, 15, 29],
      at(x, y, z) {
        // 上下往後仰、左右三折
        const fold = abs(((x + 14) % 19) - 9.5) * 0.35;
        const back = 3 - fold - z * 0.28;
        // 大頭針插在紅色叉叉上
        if (hypot(x - 7, y - 3, z - 23) <= 3.4) return x === 6 && z === 24 && y > 4 ? '#ffc4b8' : '#e8262f';
        if (near(x, y, z, 7, 2, 21, 7, -2, 16) <= 0.8) return '#c9ced8';
        if (z > 24 || abs(x) > 14 || abs(y - back) > 0.9) return null;
        if (abs(x) === 14 || z === 0 || z === 24) return '#fff6d8';
        const path = [[-11, 4], [-6, 7], [-3, 13], [3, 12], [7, 16]];
        for (let i = 1; i < path.length; i++) {
          const [ax, az] = path[i - 1], [bx, bz] = path[i];
          if (near(x, 0, z, ax, 0, az, bx, 0, bz) <= 0.9) return floor((x + z + 100) / 2) % 2 ? '#e8262f' : '#ffe9b0';
        }
        if (hypot(x + 11, z - 4) <= 1.8) return '#2b2e3a'; // 起點
        const river = 1 + Math.round(Math.sin(z * 0.45) * 3.5) - floor(z / 4);
        if (abs(x - river - 2) <= 1.6) return '#4aa9e8';
        if (hypot(x + 8, (z - 19) * 1.4) <= 4.5 || hypot(x - 9, z - 6) <= 4.5) return '#7cc65a'; // 樹林
        const panel = floor((x + 14) / 9.5) % 2;
        return (x + 100) % 9 === 4 && z % 7 === 3 ? '#d9b877' : panel ? '#efd9a0' : '#f8e6b4';
      },
    },

    phone: { swing: true, // 智慧型手機：亮螢幕加一格格彩色圖示
      size: [17, 7, 29],
      at(x, y, z) {
        const ax = abs(x);
        const corner = max(0, ax - 5) ** 2 + max(0, abs(z - 14) - 11) ** 2 > 9.5;
        if (ax > 8 || corner) return ax === 9 ? '#8d95a5' : null;
        if (abs(y) > 1) return null;
        if (y === -1) { // 背面的鏡頭
          return hypot(x - 4, z - 23) <= 2 ? (hypot(x - 4, z - 23) < 1 ? '#4fb3ee' : '#2b2e3a') : '#aeb8cc';
        }
        if (y === 0) return '#c9ced8';
        if (ax > 6 || z < 3 || z > 25) return ax <= 1 && (z === 1 || z === 27) ? '#e8ecf4' : '#4a5168';
        if (z >= 23) return abs(x + 3) <= 2 && z === 24 || x === 4 && z === 24 ? '#ffffff' : '#2f6fe0';
        if (z <= 6) return ax === 4 || ax <= 1 ? (ax === 4 ? '#57c25b' : '#ffd23f') : '#1f4fa8';
        const col = floor((x + 6) / 4.5), row = floor((z - 8) / 5);
        if ((x + 6) % 4.5 < 3 && (z - 8) % 5 < 3 && row >= 0 && row < 3) {
          return ['#e8484f', '#ffd23f', '#57c25b', '#ff8a2a', '#38c8e8', '#e86fc0', '#ffffff', '#9a6fe8', '#ff5a36'][(row * 3 + col) % 9];
        }
        return '#2f6fe0';
      },
    },

    telephone: { // 紅色老式電話：話筒橫在上面、轉盤、捲線
      size: [29, 23, 27],
      at(x, y, z) {
        const red = '#e0333a', dark = '#a92430', ax = abs(x);
        // 話筒
        if (abs(y + 3) <= 3) {
          if (hypot(ax - 10, (z - 20) * 1.2) <= 4.2 && z <= 21) return z <= 17 ? '#c9ced8' : red;
          const arch = z - 24.5 + (x / 10) ** 2 * 3;
          if (ax <= 11 && abs(arch) <= 2 && abs(y + 3) <= 2) return arch > 0.8 ? '#ff6b6b' : red;
        }
        // 話筒架
        if (ax >= 3 && ax <= 5 && abs(y + 3) <= 2 && z >= 15 && z <= 19) return dark;
        // 捲線
        const curl = hypot(x + 12.5 + Math.sin(z * 2.4) * 1.3, y - 2 - Math.cos(z * 2.4) * 1.3);
        if (z >= 2 && z <= 17 && curl <= 1) return '#e8ecf2';
        // 機身：前面是斜的
        const front = 9 - max(0, z - 2) * 0.55;
        if (z > 15 || ax > 11 - z * 0.25 || y > front || y < -8) return null;
        if (z <= 1) return dark;
        // 轉盤
        const d = hypot(x, (z - 8.5) * 1.1);
        if (y > front - 1.6 && d <= 6.8) {
          if (d < 2.2) return '#ffd23f';
          const turn = (atan2(z - 8.5, x) / PI * 5 + 10) % 1;
          if (d > 3.2 && d < 5.8 && turn > 0.2 && turn < 0.78) return '#2b2e3a';
          return '#fbf7ea';
        }
        return red;
      },
    },

    television: { swing: true, // 有天線、旋鈕和腳的電視，螢幕上在播卡通
      size: [29, 13, 30],
      at(x, y, z) {
        const wood = '#c07a3c', dark = '#8a5228';
        // 兩根天線
        if (z >= 21 && near(abs(x), y, z, 1, 0, 21, 9, 0, 28.5) <= 0.8) return '#c9ced8';
        if (hypot(abs(x) - 9, y, z - 28) <= 1.4) return '#ffd23f';
        if (z >= 21 && z <= 22 && hypot(x, y) <= 3) return '#8d95a5';
        if (z <= 2) return abs(abs(x) - 10) <= 1.5 && abs(y) <= 4 ? '#4a3020' : null;
        if (z > 20 || abs(x) > 14 || abs(y) > 5 || abs(x) === 14 && (z === 20 || z === 3)) return null;
        if (y < 5) return z === 20 || abs(x) === 14 ? dark : wood;
        // 正面
        if (x >= -12 && x <= 6 && z >= 5 && z <= 18) {
          if (x === -12 || x === 6 || z === 5 || z === 18) return '#3f4458';
          if (hypot(x - 2, z - 15) <= 1.8) return '#ffd23f';
          if (z <= 7 + max(0, 4 - abs(x + 7) * 0.8)) return '#4caf50';
          if (hypot(x + 2, z - 10) <= 2.6) { // 卡通小臉
            return abs(x + 2) === 1 && z === 11 ? '#2b2e3a' : abs(x + 2) <= 1 && z === 9 ? '#c4303d' : '#ff9a3c';
          }
          return '#6fd0fa';
        }
        if (x >= 8 && x <= 12) {
          if (hypot(x - 10, z - 16) <= 2 || hypot(x - 10, z - 11) <= 2) return '#f4efe2';
          return z >= 5 && z <= 8 && z % 2 ? '#4a3020' : '#d9a05c';
        }
        return wood;
      },
    },

    computer: { swing: true, // 桌上型電腦：螢幕、分開的鍵盤和滑鼠
      size: [29, 25, 27],
      at(x, y, z) {
        const ax = abs(x);
        // 鍵盤
        if (within(x, -13, 6) && within(y, 3, 11) && z <= 2) {
          if (z < 2) return '#aeb4c2';
          if (within(x, -12, 5) && within(y, 4, 10) && (x + 40) % 3 !== 0 && y % 2 === 0) return '#4a5168';
          return '#e8ecf4';
        }
        // 滑鼠
        if (inBall(x, y, z, 11, 7, 0, 2.8, 3.8, 3)) return x === 11 && y >= 8 ? '#4a5168' : '#e8ecf4';
        // 底座和支架
        if (z <= 1) return hypot(x / 8, (y + 6) / 5) <= 1 ? '#8d95a5' : null;
        if (z <= 8) return ax <= 2 && within(y, -8, -6) ? '#aeb4c2' : null;
        // 螢幕
        if (!within(y, -8, -4) || ax > 13 || z > 26) return null;
        if (y < -4) return '#aeb8cc';
        if (ax > 11 || z < 11 || z > 24) return z === 9 && ax <= 1 ? '#57c25b' : '#d9dee9';
        // 畫面：一個視窗加兩個桌面圖示
        if (within(x, -4, 9) && within(z, 13, 22)) return z >= 21 ? (x >= 8 ? '#e8484f' : '#f2a33c') : (z % 3 === 0 && x > -3 && x < 7 ? '#5d6478' : '#ffffff');
        if (within(x, -9, -7)) {
          if (within(z, 20, 22)) return '#ffd23f';
          if (within(z, 15, 17)) return '#57c25b';
        }
        return z <= 12 ? '#1f4fa8' : '#38a8e8';
      },
    },

    violin: (() => { // 直立的小提琴，琴弓立在右邊
      // 琴身每一層（z=0～17）的半寬：下圓大、中間往內凹的 C 形腰、上圓小
      const half = [4, 6, 7, 8, 8, 8, 7, 6, 7, 4, 4, 4, 4, 6, 6, 6, 5, 3];
      const onBody = (ax, z) => z >= 0 && z <= 17 && ax <= half[z];
      const rim = '#a8450e', wood = '#f7982f', string = '#d8cfb4', board = '#4b3540', black = '#2e2228';
      return { swing: true,
        size: [29, 5, 30],
        at(x, y, z) {
          // 琴弓：細弓桿、白弓毛，和琴身隔開
          const stick = 10;
          if (y === 0 && z >= 1 && z <= 28) {
            if (z <= 2) return x >= stick - 2 && x <= stick ? black : null; // 弓根
            if (x === stick) return '#8a4a22';
            if (x === stick - 2 && z <= 26) return '#ffffff';
            if (x === stick - 1 && z >= 27) return '#8a4a22';
          }
          const X = x + 3, ax = abs(X); // 琴的中心線在 x = -3
          // 琴頭和左右弦軸
          if (z >= 27) {
            if (z === 27 && ax >= 2 && ax <= 4) return y === 0 ? (ax === 4 ? '#e8b878' : '#a8622c') : null;
            if (z === 29) return ax <= 1 ? (X === 0 && y === 1 ? rim : wood) : null;
            return ax <= 1 ? (X === 0 && y === 1 ? string : wood) : null;
          }
          if (z === 25 && ax >= 2 && ax <= 4) return y === 0 ? (ax === 4 ? '#e8b878' : '#a8622c') : null;
          // 琴弦、琴橋、f 孔浮高一格，線條才不會被旁邊蓋得斷斷續續
          if (y === 2) {
            if (z === 7 && ax <= 2) return '#ffe7a8';
            if (X === 0 && z >= 2 && z <= 10) return string;
            return ax === 4 && z >= 5 && z <= 9 ? black : null;
          }
          // 正面的零件
          if (y === 1) {
            if (z <= 4 && ax <= (z >= 3 ? 1 : 0)) return X === 0 && z >= 2 ? string : black; // 拉弦板
            if (z === 7 && ax <= 2) return '#ffe7a8'; // 琴橋
            if (X === 0) return string;
            if (z >= 11 && ax <= 1) return board; // 指板
            if (ax === 4 && z >= 5 && z <= 9) return black; // f 孔
            if (X >= -6 && X <= -3 && z >= 1 && z <= 2) return black; // 腮托
          }
          if (z > 17) return ax <= 1 ? '#a8501a' : null; // 琴頸
          if (!onBody(ax, z)) return null;
          const edge = !onBody(ax + 1, z) || z === 0 || z === 17; // 深色邊
          return edge || y < 0 ? rim : wood;
        },
      };
    })(),

    dollar: { swing: true, // 一張一元鈔票，中間大大的 $
      size: [29, 7, 23],
      at(x, y, z) {
        const ax = abs(x), Z = z - 11;
        if (y < -1 || y > 0 || ax > 14 || abs(Z) > 11) return null;
        if (ax >= 13 || abs(Z) >= 10) return '#2f7a3a';
        const S = ['.....#.....', '.....#.....', '..#######..', '.#########.', '.###.......', '.###.......', '.########..', '..########.',
          '.......###.', '.......###.', '.#########.', '..#######..', '.....#.....', '.....#.....'];
        if (S[7 - Z]?.[x + 5] === '#') return '#17582a';
        if (hypot(x / 8, Z / 9.5) <= 1) return '#f1f8da';
        // 四個角落的數字 1
        const u = x - (x > 0 ? 11 : -11), v = Z - (Z > 0 ? 6 : -6);
        if (u === 0 && abs(v) <= 2 || u === -1 && v === 1 || v === -2 && abs(u) <= 1) return '#17582a';
        return '#8fd07a';
      },
    },

    train: { // 蒸汽火車頭，車頭朝 -x，冒白煙
      size: [29, 15, 30],
      at(x, y, z) {
        const ay = abs(y);
        // 鐵軌和枕木
        if (z === 0) return ay >= 4 && ay <= 5 ? '#c9ced8' : (x + 40) % 4 === 0 && ay <= 7 ? '#a86c33' : null;
        // 輪子
        for (const [cx, R] of [[-7, 3.2], [0, 3.2], [8.5, 4.4]]) {
          const r = hypot(x - cx, z - R - 0.5);
          if (ay >= 5 && ay <= 6 && r <= R) return r < 1.2 ? '#ffd23f' : r > R - 1.2 ? '#2b2e3a' : '#e5383b';
        }
        if (ay === 7 && z >= 3 && z <= 4 && within(x, -7, 8)) return '#c9ced8'; // 連桿
        // 底盤和排障器
        if (within(z, 7, 9) && within(x, -12, 14) && ay <= 5) return '#e5383b';
        if (x >= -14 && x <= -11 && z >= 1 && z <= 7 && ay <= 5 && x >= -11 - (7 - z) * 0.55) return (y + 20) % 3 ? '#ffc31f' : '#8a5a1e';
        // 駕駛室
        if (within(x, 3, 14) && ay <= 6) {
          if (within(z, 23, 25)) return ay <= 6 ? '#e5383b' : null;
          if (within(z, 10, 22)) {
            if (within(z, 15, 20) && (within(x, 5, 12) && ay === 6 || x === 3 && within(ay, 2, 5))) return '#aee4f7';
            return x === 3 || x === 14 || ay === 6 && z === 13 ? '#ffd23f' : '#2f6fd0';
          }
        }
        // 圓圓的鍋爐
        const boil = hypot(y, z - 14.5);
        if (within(x, -11, 3) && boil <= 5.4) {
          if (x === -11) return boil < 2.4 ? '#fff4a8' : '#2b2e3a'; // 車頭燈
          if (x === -6 || x === 0) return '#ffd23f';
          return '#4a86e0';
        }
        // 汽笛和煙囪
        if (inBall(x, y, z, -2, 0, 20.5, 2.6)) return '#ffd23f';
        const pipe = hypot(x + 8, y);
        if (within(z, 19, 23) && pipe <= (z >= 22 ? 3.4 : 2.2)) return z === 22 ? '#e5383b' : '#3a3f4f';
        // 白煙
        for (const [cx, cz, s] of [[-8, 25, 2], [-4.5, 27, 2.6], [0.5, 27.5, 2.3]]) {
          if (hypot(x - cx, y, z - cz) <= s) return '#f4f6fb';
        }
        return null;
      },
    },

    light: { swing: true, // 亮著的燈泡，周圍有光線
      size: [29, 17, 30],
      at(x, y, z) {
        const r = hypot(x, y);
        // 螺紋燈頭
        if (z <= 1) return r <= 2.6 ? '#4a5168' : null;
        if (z <= 9) return r <= (z % 3 ? 5 : 4) ? (z % 3 ? '#c9ced8' : '#6d7587') : null;
        // 梨形玻璃泡
        const bulb = hypot(x, y, z - 19) <= 8.4 || z <= 16 && r <= 3.8 + (z - 10) * 0.65;
        if (bulb) {
          if (y > 0) { // 燈絲
            if (abs(abs(x) - 2) < 0.6 && within(z, 10, 17)) return '#e8720c';
            const coil = hypot(x, z - 19.5);
            if (coil <= 3.4 && coil > 2.1) return '#e8720c';
          }
          return within(x, -6, -5) && y > 2 && within(z, 20, 23) ? '#ffffff' : '#ffe14a';
        }
        // 放射出去的光
        if (abs(y) > 0.5) return null;
        for (const deg of [-5, 30, 60, 90, 120, 150, 185]) {
          const c = Math.cos(deg * PI / 180), s = Math.sin(deg * PI / 180);
          if (near(x, y, z, c * 10.5, 0, 19 + s * 9, c * 13.8, 0, 19 + s * 10.5) <= 0.75) return '#fff08a';
        }
        return null;
      },
    },

    math: { swing: true, // ＋－×÷ 四塊積木
      size: [29, 11, 27],
      at(x, y, z) {
        const right = x > 0, top = z > 13;
        const u = x - (right ? 7 : -7), v = z - (top ? 20 : 6);
        if (abs(u) > 6 || abs(v) > 6 || abs(y) > 5) return null;
        const au = abs(u), av = abs(v);
        const kind = top ? (right ? 1 : 0) : right ? 3 : 2;
        const mark = [
          au <= 1 && av <= 4 || av <= 1 && au <= 4, // ＋
          av <= 1 && au <= 4, // －
          au <= 4 && av <= 4 && abs(au - av) <= 1, // ×
          v === 0 && au <= 4 || au <= 1 && within(av, 2, 4) && !(au === 1 && av !== 3), // ÷
        ][kind];
        if (y === 5) return mark ? '#ffffff' : null;
        const [face, edge] = [['#e8484f', '#a92430'], ['#2f7fe0', '#1f4fa8'], ['#3fae4a', '#23752e'], ['#f08a1a', '#b25c08']][kind];
        return au === 6 || av === 6 ? edge : face;
      },
    },

    Chinese: { swing: true, // 紅色牌子上一個金色的「中」
      size: [29, 9, 29],
      at(x, y, z) {
        const ax = abs(x);
        if (z <= 1) return within(ax, 7, 10) && abs(y) <= 4 ? '#8a5228' : null;
        if (z === 2) return within(ax, 8, 9) && abs(y) <= 1 ? '#8a5228' : null;
        if (ax > 14) return null;
        // 浮起來的「中」字
        const box = ax <= 10 && within(z, 10, 22) && (ax >= 8 || z <= 12 || z >= 20);
        const line = ax <= 1 && within(z, 5, 27);
        if (within(y, 2, 3)) return box || line ? '#ffd83a' : null;
        if (abs(y) > 1) return null;
        return ax >= 13 || z <= 4 || z >= 28 ? '#e0a92e' : '#d8303a';
      },
    },

    English: { swing: true, // A B C 三塊字母積木
      size: [29, 11, 28],
      at(x, y, z) {
        const blocks = [
          [-7, 6, '#e8484f', '#a92430', ['..###..', '.#####.', '##...##', '##...##', '#######', '#######', '##...##', '##...##', '##...##']],
          [7, 6, '#2f7fe0', '#1f4fa8', ['######.', '##...##', '##...##', '##..##.', '#####..', '##..##.', '##...##', '##...##', '######.']],
          [0, 20, '#2f9e40', '#1c6b2a', ['.#####.', '#######', '##...##', '##.....', '##.....', '##.....', '##...##', '#######', '.#####.']],
        ];
        for (const [cx, cz, color, dark, glyph] of blocks) {
          const u = x - cx, v = z - cz;
          if (abs(u) > 6 || v < -6 || v > 7 || abs(y) > 5) continue;
          const letter = glyph[4 - v]?.[u + 3] === '#';
          if (y === 5) return letter ? '#ffffff' : null;
          return abs(u) === 6 || v === -6 || v === 7 ? dark : color;
        }
        return null;
      },
    },
  });
}
