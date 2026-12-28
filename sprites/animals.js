// 動物。四隻腳的多半身體橫著（頭在 -x 那邊、臉轉向 +y），開場角度才看得到側面輪廓。
{
  const INK = '#23242b', WHITE = '#ffffff';

  // 兩點之間的圓棒，半徑由 r0 漸變到 r1
  const rod = (x, y, z, [ax, ay, az], [bx, by, bz], r0, r1 = r0) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) <= r0 + (r1 - r0) * t;
  };
  const bend = (x, y, z, points, r0, r1 = r0) => points.slice(1).some((end, i) =>
    rod(x, y, z, points[i], end, r0 + (r1 - r0) * i / (points.length - 1), r0 + (r1 - r0) * (i + 1) / (points.length - 1)));
  // 正面看過去的一對眼睛，ex 給 .5 結尾才會是兩格寬；左上角點一格亮光
  const eye = (x, z, ex, ez, shine = true) => {
    if (abs(abs(x) - ex) > 0.6 || abs(z - ez) > 1) return null;
    return shine && z === ez + 1 && x < 0 === abs(x) >= ex ? WHITE : INK;
  };
  // 整隻轉一個角度，正值是頭往左轉
  const turned = (angle, at) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return (x, y, z) => at(x * c + y * s, y * c - x * s, z);
  };

  Object.assign(SPRITES, {
    dog: { start: 0.6,
      size: [29, 23, 25],
      at(x, y, z) {
        const tan = '#d99a52', dark = '#8a4f2a', cream = '#fbeed2';
        const X = x + 7; // 頭的中線
        // 垂在臉兩邊的大耳朵
        if (inBall(abs(X), y, z, 6.8, 2, 15, 2.1, 2.8, 6.2)) return dark;
        // 長嘴巴
        if (inBall(X, y, z, 0, 7.5, 14.2, 3.2, 3.8, 2.7)) {
          if (y >= 9 && z >= 15 && abs(X) <= 1.6) return INK;
          if (y > 9 && abs(X) < 0.5 && z < 15) return dark;
          return cream;
        }
        if (inBall(X, y, z, 0, 9.3, 11, 1.5, 1.7, 1.6)) return '#ee5d70'; // 舌頭
        if (inBall(X, y, z, 0, 2, 17, 6, 5.5, 5.8)) {
          if (y > 3) { const e = eye(X, z, 2.5, 18); if (e) return e; }
          return y > 3 && abs(X) < 1.2 ? cream : tan;
        }
        if (z >= 10 && z <= 11 && inBall(x, y, z, -5.5, 1, 11, 4, 4.3, 3)) return z === 10 && y > 3 && abs(X) < 1.5 ? '#f7d54a' : '#d9363a';
        if (inBall(x, y, z, 4, -1, 9.5, 9.5, 5.5, 5.2)) return z < 7.5 || x < -1 && y > 0 ? cream : inBall(x, y, z, 6, -1, 14, 5, 7, 4) ? dark : tan;
        const legX = abs(x - 4) - 6, legY = abs(y + 1) - 3.5;
        if (z < 8 && hypot(legX, legY) <= 1.9) return z < 2 ? cream : tan;
        if (bend(x, y, z, [[12, -1, 11], [13.5, -1, 16], [12.5, -1, 20]], 1.8, 1.2)) return z > 17 ? cream : tan;
        return null;
      },
    },

    elephant: {
      size: [29, 29, 27],
      at(x, y, z) {
        const skin = '#9aabc4', deep = '#7f90ab';
        // 大扇子耳朵
        const ear = hypot((abs(x) - 9.3) / 5.4, (z - 17) / 8.6);
        if (ear <= 1 && abs(y - 1) <= 1.2 && abs(x) > 5) return y > 1 && ear < 0.68 ? '#eaa9b4' : skin;
        // 長鼻子，末端往上捲
        const trunk = [[0, 9, 17], [0, 11.5, 12], [0, 11.5, 6], [0, 12, 3.5], [0, 13.5, 3], [0, 13.8, 6]];
        if (bend(x, y, z, trunk, 3, 1.5)) return y > 9 && z % 3 === 0 ? deep : skin;
        if (bend(abs(x), y, z, [[3.5, 8, 12], [4.8, 11, 9], [5, 13.5, 10.5]], 1.3, 0.8)) return '#fff6df';
        if (inBall(x, y, z, 0, 4, 17.5, 7, 6.5, 7.5)) {
          if (y > 7) { const e = eye(x, z, 3.5, 19); if (e) return e; }
          return skin;
        }
        if (inBall(x, y, z, 0, -5, 12.5, 8, 8, 7.5)) return skin;
        const leg = hypot(abs(x) - 5, abs(y + 4) - 5);
        if (z < 10 && leg <= 3.1) return z < 2 && y > -4 && leg > 2 && abs(abs(x) - 5) !== 1 ? '#f4ecda' : deep;
        if (bend(x, y, z, [[0, -12, 14], [0, -13.5, 9], [0, -13.5, 6]], 0.9)) return z < 8 ? '#4b556b' : deep;
        return null;
      },
    },

    lion: {
      size: [27, 23, 29],
      at(x, y, z) {
        const fur = '#f6c04c', mane = '#b25a22', tip = '#8c4019', cream = '#fdebbd';
        const Z = z - 17;
        // 臉
        if (inBall(x, y, z, 0, 5.5, 16.5, 6, 4, 6.2)) {
          if (y > 7) {
            const e = eye(x, z, 2.5, 18); if (e) return e;
            if (z >= 14 && z <= 15 && abs(x) <= (z - 13) * 1) return '#6b3320';
            if (hypot(abs(x) - 1.8, z - 12.5) < 2.3) return abs(x) < 0.5 ? '#6b3320' : cream;
          }
          return fur;
        }
        if (inBall(abs(x), y, z, 6, 5, 23, 2.4, 1.6, 2.4)) return y > 5 && hypot(abs(x) - 6, z - 23) < 1.3 ? '#d9825a' : fur;
        // 一圈鋸齒狀的鬃毛
        const spike = slice(x, Z, 18) % 2;
        if (hypot(x, Z) <= 10 + spike * 1.6 && abs(y - 1.5) <= 4 - hypot(x, Z) * 0.18) return spike ? tip : mane;
        // 坐著的身體和兩隻前腳
        if (hypot(abs(x) - 3.2, y - 5) <= 1.9 && z < 10) return z < 2 ? cream : fur;
        if (inBall(abs(x), y, z, 3.2, 6, 1, 2.4, 2.6, 1.8)) return cream;
        if (inBall(x, y, z, 0, -1, 6, 6.2, 6, 7.5)) return y > 2 && abs(x) < 2 ? cream : fur;
        if (inBall(abs(x), y, z, 5.5, -2, 3, 3, 5, 3.8)) return fur;
        // 尾巴往右邊伸出去，末端有一撮毛
        if (bend(x, y, z, [[2, -7, 1], [9, -6, 1], [11.5, -2, 3], [11, 0, 8]], 1.1)) return fur;
        if (inBall(x, y, z, 11, 0, 10, 2.1, 2.1, 2.8)) return mane;
        return null;
      },
    },

    monkey: {
      size: [29, 21, 27],
      at(x, y, z) {
        const fur = '#a5663a', deep = '#86502e', face = '#f6c99a';
        // 右手拿香蕉
        if (bend(x, y, z, [[-13, 6, 17], [-10.5, 6.5, 13], [-8.5, 6.5, 9], [-5, 6.5, 8]], 1.3, 1.9)) return z > 16 ? '#6b4a22' : '#ffd93b';
        if (inBall(x, y, z, 0, 2, 19, 7, 6, 6.5)) {
          if (y > 4) {
            const e = eye(x, z, 2.5, 20); if (e) return e;
            const mask = hypot(abs(x) - 2.4, z - 20) < 3.1 || inBall(x, 0, z, 0, 0, 15.8, 5.6, 1, 3.6);
            if (z === 17 && abs(x) === 1) return '#6b3320';
            if (z === 14 && abs(x) <= 2 || z === 15 && abs(x) === 3) return '#8c3b30';
            if (mask) return face;
          }
          return fur;
        }
        // 兩邊的大圓耳朵
        const ear = hypot(abs(x) - 8.6, z - 19);
        if (ear <= 3.8 && abs(y - 1) <= 1.2) return ear < 2.3 && y > 1 ? face : fur;
        // 長手臂
        if (bend(x, y, z, [[-4, 1, 12], [-9, 2, 9], [-7, 6, 8]], 1.7)) return inBall(x, y, z, -7, 6, 8, 2.3) ? face : deep;
        if (bend(x, y, z, [[4, 1, 12], [8, 3, 7], [6, 6, 2]], 1.7)) return inBall(x, y, z, 6, 6, 2, 2.3) ? face : deep;
        if (inBall(x, y, z, 0, 0, 8.5, 5.5, 5, 6.5)) return inBall(x, 0, z, 0, 0, 8, 3.4, 1, 4.6) && y > 1 ? face : fur;
        // 彎著的腿和腳掌
        if (bend(abs(x), y, z, [[3, 0, 4], [7, 4, 4.5], [5, 7, 1.5]], 2)) return fur;
        if (inBall(abs(x), y, z, 4.5, 8, 1, 2.2, 2.6, 1.8)) return face;
        // 捲起來的長尾巴
        const curl = [[2, -5, 3], [8, -7, 3], [12, -7, 8], [12.5, -6, 14], [10.5, -6, 17], [8, -6, 15], [9, -6, 12.5], [10.5, -6, 13.5]];
        if (bend(x, y, z, curl, 1.2)) return deep;
        return null;
      },
    },

    rabbit: {
      size: [21, 21, 30],
      at(x, y, z) {
        const fur = '#f4f1ec', shade = '#e2dcd8', pink = '#f59bb0';
        // 紅蘿蔔
        if (bend(x, y, z, [[0, 8, 1], [0, 8, 7.5]], 0.6, 2.3)) return z === 3 || z === 6 ? '#d9651d' : '#f7882a';
        if (inBall(abs(x), y, z, 1.4, 8, 9.3, 1.2, 1.2, 1.8)) return '#4fae4a';
        if (inBall(x, y, z, 0, 2, 15, 6.5, 5.6, 5.4)) {
          if (y > 4) {
            const e = eye(x, z, 2.5, 16, false); if (e) return e;
            if (z === 14 && abs(x) <= 1) return '#e8607f';
            if (z === 13 && abs(x) < 0.5) return '#8a5560';
            if (z >= 11 && z <= 12 && abs(x) <= 1) return x === 0 ? '#9a9298' : WHITE;
            if (hypot(abs(x) - 4.5, z - 13) < 1.3) return pink;
          }
          return fur;
        }
        // 長耳朵，稍微往外張
        const lean = abs(x) - 2.8 - max(0, z - 19) * 0.17;
        if (hypot(lean / 2.4, (z - 23.5) / 6.3) <= 1 && abs(y - 1) <= 1.3) return y > 1 && hypot(lean / 1.2, (z - 23.5) / 4.8) <= 1 ? pink : fur;
        if (inBall(abs(x), y, z, 2.6, 6.2, 7, 1.8, 2.2, 1.8)) return fur; // 捧著的前腳
        if (inBall(x, y, z, 0, -1.5, 6, 6, 6, 6.2)) return y > 2 ? shade : fur;
        if (inBall(abs(x), y, z, 5, 3, 1.5, 2.8, 5.2, 2)) return y > 6 && z === 1 ? pink : fur; // 大後腳
        if (inBall(x, y, z, 0, -8, 5, 3)) return WHITE;
        return null;
      },
    },

    tiger: { start: 0.6,
      size: [29, 19, 23],
      at(x, y, z) {
        const orange = '#f7861f', stripe = '#3a2418', white = '#fff4e2';
        const X = x + 7;
        if (inBall(X, y, z, 0, 3, 14, 7.2, 5.6, 6.6)) {
          const side = abs(X);
          if (y > 4) {
            if (side >= 2 && side <= 4 && z >= 14 && z <= 16) return side <= 3 && z <= 15 ? INK : white;
            if (z === 13 && side <= 1) return '#e0586a';
            if (z === 12 && side < 0.5 || z === 11 && side === 1) return stripe;
            if (hypot(side - 1.8, z - 11) < 2.7 || hypot(side - 2.8, z - 17.3) < 1.3) return white;
          }
          // 額頭三撇、臉頰兩撇
          if (z >= 17 && (side < 0.5 || abs(side - 3.5 - (z - 17) * 0.3) < 0.8 && z >= 18)) return stripe;
          if (side >= 5 && y <= 5 && (z === 14 || z === 11)) return stripe;
          return orange;
        }
        if (inBall(abs(X), y, z, 5.2, 2.5, 20, 2.5, 1.8, 2.5)) return y > 3 && hypot(abs(X) - 5.2, z - 20) < 1.3 ? white : stripe;
        const band = ((floor(x + 30.5) % 4) + 4) % 4 === 0;
        if (inBall(x, y, z, 4, -1, 10, 10, 5.4, 5.2)) return band && z > 8 ? stripe : z < 8 ? white : orange;
        const legX = abs(x - 4.5) - 6, legY = abs(y + 1) - 3.5;
        if (z < 9 && hypot(legX, legY) <= 2.1) return z < 2 ? white : z === 4 || z === 6 ? stripe : orange;
        if (bend(x, y, z, [[13, -1, 11], [13.3, -1, 16], [11, -1, 20], [8, -1, 20]], 1.4)) {
          return (x > 12 ? z % 3 === 0 : floor(x + 30) % 3 === 0) || x < 9 ? stripe : orange;
        }
        return null;
      },
    },

    horse: { start: 0.6,
      size: [29, 15, 30],
      at(x, y, z) {
        const coat = '#b5672f', mane = '#f4dca0', hoof = '#4c3b36';
        const neck = [[-1.5, 0, 14], [-6.5, 1, 22.5]];
        const head = [[-7, 1.2, 23.5], [-12.3, 3.2, 18.5]];
        if (rod(x, y, z, ...head, 3.4, 2.4)) {
          if (hypot(x + 8.3, z - 24) < 1.3 && (y > 2.5 || y < -0.5)) return INK;
          if (x < -10.8 && z < 21) return hypot(x + 13, z - 19) < 1.1 && abs(y - 3) > 0.8 ? INK : '#e9c3a0';
          if (x > -11 && x < -7 && y > 2.5 && z > 20 && abs(x + z - 14) < 1.3) return '#fff4e0'; // 鼻樑白斑
          return coat;
        }
        // 耳朵和瀏海
        if (bend(x, abs(y - 1), z, [[-6.5, 2.2, 25], [-5.8, 2.8, 28.8]], 1.4, 0.5)) return coat;
        if (bend(x, y, z, [[-6.5, 1, 27], [-9.5, 2.5, 25.5]], 1.2)) return mane;
        if (rod(x, y, z, [-4, 0.5, 26], [1, 0, 16], 1.9, 1.7)) return (z + floor(x)) % 4 === 0 ? '#e2c07a' : mane;
        if (rod(x, y, z, ...neck, 3.6, 2.8)) return coat;
        if (inBall(x, y, z, 4, 0, 13.5, 8.5, 4.6, 4.8)) return coat;
        // 細長的腿
        const legX = abs(x - 4) - 5.8, legY = abs(y) - 3;
        if (z < 13 && hypot(legX, legY) <= (z > 9 ? 2.2 : 1.5)) return z < 2 ? hoof : z < 4 ? '#fff4e0' : coat;
        if (bend(x, y, z, [[11.5, 0, 16], [13.3, 0, 13], [13, 0, 4]], 1.3, 2)) return floor(x + z) % 4 === 0 ? '#e2c07a' : mane;
        return null;
      },
    },

    pig: { start: 0.6,
      size: [29, 21, 23],
      at(x, y, z) {
        const skin = '#f79faf', deep = '#e57b92', nose = '#ffc4cb';
        const X = x + 6;
        // 扁扁的大鼻子
        if (hypot(X / 4.2, (z - 10) / 3.3) <= 1 && y >= 5 && y <= 10) {
          if (y >= 9 && abs(abs(X) - 1.8) < 0.9 && abs(z - 10) <= 1) return '#8a3249';
          return y >= 9 ? nose : deep;
        }
        if (inBall(X, y, z, 0, 2, 12, 7, 6, 6.8)) {
          if (y > 4) {
            const e = eye(X, z, 3.5, 15); if (e) return e;
            if (hypot(abs(X) - 5, z - 10) < 1.3) return '#f26d85';
          }
          return skin;
        }
        // 三角耳朵，尖端往前折
        if (bend(abs(X), y, z, [[4, 2, 16.5], [6, 2.5, 20], [6.5, 5, 20]], 2.3, 0.6)) return y > 3 ? deep : skin;
        if (inBall(x, y, z, 3, -1, 10.5, 9.8, 7, 7)) return skin;
        const legX = abs(x - 3) - 5.5, legY = abs(y + 1) - 4;
        if (z < 6 && hypot(legX, legY) <= 2.1) return z < 2 ? '#8a4a55' : skin;
        // 捲捲尾巴
        const turn = [[12, -1, 11]];
        for (let i = 0; i <= 12; i++) turn.push([12.3 + Math.sin(i * 0.55) * 1.9 + i * 0.03, -1, 14.3 - Math.cos(i * 0.55) * 2.7]);
        if (bend(x, y, z, turn, 0.85)) return deep;
        return null;
      },
    },

    ant: {
      size: [30, 29, 24],
      at: turned(0.25, (x, y, z) => {
        const body = '#d0502f', limb = '#a83a26', shine = '#ee7a4c';
        // 頭
        if (inBall(x, y, z, -8, 1, 12, 5.6, 5.6, 5.6)) {
          const eyeX = abs(x + 8) - 2.4;
          if (y > 3 && hypot(eyeX, z - 13.5) < 2) return hypot(eyeX + 0.3, z - 13.2) < 1.1 ? INK : WHITE;
          if (y > 4 && z === 9 && abs(x + 8) <= 2 || y > 4 && z === 10 && abs(abs(x + 8) - 3) < 0.5) return INK;
          return z > 15 ? shine : body;
        }
        // 胸、細腰、肚子
        if (inBall(x, y, z, 0.5, 0, 10, 3.8, 3.4, 3.4)) return z > 11 ? shine : body;
        if (rod(x, y, z, [-4, 0, 11], [7, 0, 11], 1.2)) return limb;
        if (inBall(x, y, z, 8.5, 0, 12, 6, 5.6, 5.8)) return z > 15 ? shine : abs(x - 8) < 0.6 || abs(x - 11) < 0.6 ? limb : body;
        // 六隻腳
        for (const [from, knee, foot] of [[-1.5, -5, -7], [0.5, 1, 2], [2.5, 7, 11]]) {
          if (bend(x, abs(y), z, [[from, 2, 9], [knee, 8, 12], [foot, 12, 0.5]], 1, 0.9)) return limb;
        }
        // 彎折的觸角
        if (bend(x, abs(y - 1), z, [[-9, 2, 16], [-10, 5, 21.5], [-13, 8, 20]], 0.8)) return limb;
        if (inBall(x, abs(y - 1), z, -13, 8, 20, 1.5)) return shine;
        return null;
      }),
    },

    bear: {
      size: [27, 19, 30],
      at(x, y, z) {
        const fur = '#8d5a37', deep = '#74482c', pale = '#d9ab74';
        // 嘴鼻
        if (inBall(x, y, z, 0, 5.8, 20.5, 3.6, 2.8, 2.9)) {
          if (y > 6 && z >= 21 && z <= 22 && abs(x) <= (z - 20) * 0.9) return INK;
          if (y > 7 && (abs(x) < 0.5 && z === 20 || z === 19 && abs(x) === 1)) return INK;
          return pale;
        }
        if (inBall(x, y, z, 0, 1, 22.5, 7.2, 6, 6.2)) {
          if (y > 4) { if (abs(abs(x) - 3) < 0.6 && z >= 23 && z <= 25) return z === 25 && x < 0 ? WHITE : INK; }
          return fur;
        }
        const ear = hypot(abs(x) - 5.5, z - 27);
        if (ear <= 2.7 && abs(y) <= 1.5) return y > 0 && ear < 1.4 ? pale : deep;
        // 站直身體，兩手往旁邊張開
        if (bend(abs(x), y, z, [[6, 0, 15], [10, 2, 13], [10.5, 4, 17]], 2.8, 2.4)) return inBall(abs(x), y, z, 10.5, 6, 17.5, 2.2) ? pale : deep;
        if (inBall(x, y, z, 0, 0, 11, 8.2, 6.8, 8.8)) return y > 3 && hypot(x / 5, (z - 10) / 6) <= 1 ? pale : fur;
        const leg = abs(x) - 4.8;
        if (inBall(leg, y, z, 0, 2, 2, 3.6, 4.8, 3)) return y > 5 && hypot(leg, z - 2) < 2 ? pale : deep;
        if (hypot(leg, y) <= 3.4 && z < 9) return deep;
        return null;
      },
    },

    bird: {
      size: [25, 25, 29],
      at(x, y, z) {
        // 樹枝和葉子
        if (rod(x, y, z, [-11, 0, 1.8], [11, 0, 1.8], 1.9)) return floor(x) % 5 === 0 ? '#6e4a30' : '#96673f';
        if (inBall(x, y, z, 9, 2, 3.5, 3, 2, 1.3)) return '#5fb24a';
        return turned(0.95, (u, v, w) => {
          const blue = '#3d9be6', wing = '#2566b8', belly = '#ffd45a', beak = '#f7902a';
          if (bend(u, v, w, [[0, 6.5, 19], [0, 11.5, 18.3]], 2.3, 0.4)) return beak;
          if (inBall(u, v, w, 0, 2.5, 20, 5.8, 5.6, 5.6)) {
            if (v > 3.5 && abs(u) > 2 && hypot(v - 5.6, w - 21.3) < 1.6) return w > 21.5 && v > 5.8 ? WHITE : INK;
            return v > 4 && w < 18 ? belly : blue;
          }
          if (bend(u, v, w, [[0, 1, 25], [0, -1.5, 28]], 1.2, 0.7)) return wing;
          if (inBall(abs(u), v, w, 6, -1.5, 12, 2, 5.2, 3.8)) return w < 11 && v < 0 ? '#1d4f94' : wing;
          if (inBall(u, v, w, 0, 0, 13, 6.2, 6.8, 6.4)) return v > 1.5 && w < 17 ? belly : blue;
          // 翹起來的尾羽
          if (abs(u) <= 2.6 && rod(0, v, w, [0, -5, 11], [0, -11.5, 17], 1.6)) return abs(u) < 1 ? blue : wing;
          if (hypot(abs(u) - 2.6, v - 1) < 1 && w < 8 && w > 2) return beak;
          if (w >= 3 && w < 4.5 && abs(abs(u) - 2.6) < 1.8 && v > -1 && v < 4) return beak;
          return null;
        })(x, y, z);
      },
    },

    cow: { start: 0.6,
      size: [29, 21, 27],
      at(x, y, z) {
        const white = '#f6f3ec', black = '#2f313d', pink = '#f7a8b4';
        const X = x + 7;
        // 粉紅大口鼻
        if (inBall(X, y, z, 0, 7, 14.5, 4.8, 3.2, 3.5)) return y > 8 && z >= 14 && z <= 16 && abs(abs(X) - 2) < 0.8 ? '#8a3a4c' : pink;
        if (inBall(X, y, z, 0, 3, 18, 5.4, 4.8, 6)) {
          if (y > 5) { const e = eye(X, z, 2.5, 19, false); if (e) return X < -1 ? WHITE : e; }
          return X < -1 && z > 15 || X > 3.5 && z > 20 ? black : white;
        }
        if (bend(abs(X), y, z, [[2.8, 2, 22.5], [5.2, 2, 24.5], [4.6, 2.5, 26]], 1.3, 0.7)) return '#f0c56a';
        if (inBall(abs(X), y, z, 7, 2, 20, 2.8, 1.5, 1.8)) return y > 2.5 && abs(X) < 8 ? pink : black;
        // 身體上的大塊黑斑
        const patch = inBall(x, y, z, 2, 6, 14, 4.5, 4, 4) || inBall(x, y, z, 11, 3, 16, 4.2, 6, 4)
          || inBall(x, y, z, 5, -5, 17, 5, 5, 4.5) || inBall(x, y, z, -1, -2, 19, 4);
        // 乳房
        if (inBall(x, y, z, 6, 0, 7.5, 4, 4.4, 3)) return pink;
        if (hypot(abs(x - 6) - 1.8, abs(y) - 2) < 0.9 && z >= 3 && z < 7) return '#e8808f';
        if (hypot((x - 3.5) / 10, (y + 1) / 6.2) ** 4 + abs((z - 13.5) / 5.6) ** 4 <= 1) return patch ? black : white;
        const legX = abs(x - 3.5) - 7.3, legY = abs(y + 1) - 4;
        if (z < 10 && hypot(legX, legY) <= 1.9) return z < 2 ? '#8a6a50' : white;
        if (bend(x, y, z, [[12.5, -1, 16], [14, -1, 12], [14, -1, 7]], 0.8)) return white;
        if (inBall(x, y, z, 13.3, -1, 6, 1.4, 1.6, 2.4)) return black;
        return null;
      },
    },

    rat: {
      size: [30, 27, 17],
      at: turned(0.55, (x, y, z) => {
        const fur = '#a3a9b6', belly = '#d6d8de', pink = '#f49cab';
        // 尖尖的頭
        const nose = [-13.5, 4, 4.5];
        if (inBall(x, y, z, ...nose, 1.3)) return '#ee6f85';
        if (rod(x, y, z, [-5, 1.5, 7.5], nose, 4.6, 0.8)) {
          if (hypot(x + 8.5, z - 8.5) < 1.5 && (y > 3.5 || y < 0.5)) return INK;
          return z < 5 ? belly : fur;
        }
        // 大圓耳朵
        for (const [ex, ey] of [[-2.5, 4.8], [-2, -3.4]]) {
          const ring = hypot(x - ex, z - 12.8);
          if (ring <= 4 && abs(y - ey) <= 1) return ring < 2.6 && y > ey - 0.5 ? pink : fur;
        }
        // 鬍鬚
        for (const side of [1, -1]) {
          if (rod(x, y, z, [-11.5, 4, 5], [-11.5, 4 + side * 5.5, 6.5], 0.45)) return '#e4e6ec';
        }
        if (inBall(x, y, z, 1, 0, 6.5, 8.6, 6, 6)) return z < 4 ? belly : fur;
        if (inBall(abs(x + 0.5), abs(y), z, 5.5, 4.2, 1, 2, 2.2, 1.5)) return pink; // 腳
        // 細長的尾巴繞到前面
        if (bend(x, y, z, [[8, -1, 4], [12.5, -2, 2], [13.8, 2, 1], [12, 6.5, 1], [7, 8.8, 1], [2, 8.8, 1.5], [-1, 9.5, 3]], 1.3, 0.8)) return pink;
        return null;
      }),
    },

    snake: {
      size: [29, 29, 29],
      at(x, y, z) {
        const green = '#5cbf46', dark = '#2f8a3a', belly = '#f5e27a';
        const Y = y + 1;
        // 分叉的紅舌頭
        if (bend(x, y, z, [[0, 9, 23], [0, 12, 22]], 0.8)) return '#f0414e';
        if (bend(abs(x), y, z, [[0, 12, 22], [1.8, 13.8, 21.5]], 0.75)) return '#f0414e';
        // 扁寬的頭
        if (inBall(x, y, z, 0, 5.5, 24.5, 5.2, 5, 3.5)) {
          if (hypot(abs(x) - 3, y - 7.5, z - 26) < 2.1) return hypot(abs(x) - 3, z - 26) < 1.1 ? INK : WHITE;
          return z < 23.5 ? belly : green;
        }
        // 抬起來的脖子
        if (bend(x, y, z, [[0, -5, 11], [0, -3.5, 16], [0, 0, 19.5], [0, 3, 23]], 2.4)) return y > -2.2 && abs(x) < 1.6 ? belly : z % 4 === 0 ? dark : green;
        // 盤起來的三圈
        const around = slice(x, Y, 20);
        for (const [wide, high, edge] of [[11.2, 2.3, 1], [8.2, 7, 6], [5.2, 11.7, 10.7]]) {
          if (hypot(hypot(x, Y) - wide, z - high) > 2.45) continue;
          if (z <= edge) return belly;
          return around % 4 === 0 && z > high + 1 ? dark : green;
        }
        if (bend(x, y, z, [[10, -3, 1.5], [12.5, 3, 1.3], [11.5, 9, 1], [8, 11.5, 1]], 1.8, 0.4)) return green;
        return null;
      },
    },

    duck: {
      size: [29, 29, 27],
      at(x, y, z) {
        // 浮在水面上
        const water = hypot(x, y);
        if (z < 2 && water <= 13.8) return abs(water - 11.5) < 0.8 ? '#bfe6f6' : '#4aa6dc';
        return turned(1.05, (u, v, w) => {
          const yellow = '#ffd634', wing = '#f0b41c', bill = '#f7801e';
          // 寬扁的嘴
          if (v >= 8 && hypot(u / 3.8, (v - 8) / 7) <= 1 && w >= 14.5 && w <= 17.5) return w > 15.5 && w < 16.5 ? '#c9560f' : bill;
          if (inBall(u, v, w, 0, 4.5, 18.5, 6.2, 6, 6.2)) {
            if (v > 6.5 && abs(u) > 2 && hypot(v - 8, w - 20.5) < 1.7) return w > 21 ? WHITE : INK;
            return yellow;
          }
          if (inBall(abs(u), v, w, 6.8, -3, 9, 1.8, 6, 3.4)) return wing;
          if (inBall(u, v, w, 0, -1.5, 7, 7.6, 9.6, 6.2)) return yellow;
          if (bend(u, v, w, [[0, -8, 7], [0, -12.5, 13]], 3.6, 0.6)) return yellow; // 翹尾巴
          return null;
        })(x, y, z);
      },
    },

    animal: { swing: true, // 熊、兔子、小鳥站在一起
      size: [29, 19, 29],
      at(x, y, z) {
        // 前面左邊：兔子，特徵是長耳朵
        const rx = x + 8, white = '#f4f1ec', pink = '#f59bb0';
        if (inBall(rx, y, z, 0, 4, 9.5, 4.8, 4.2, 4.2)) {
          if (y > 6) {
            const e = eye(rx, z, 2, 10, false); if (e) return e;
            if (z === 8 && abs(rx) <= 0.6) return '#e8607f';
          }
          return white;
        }
        const lean = abs(rx) - 2.2 - max(0, z - 14) * 0.12;
        if (hypot(lean / 1.9, (z - 17) / 5) <= 1 && abs(y - 4) <= 1.2) return y > 4 && hypot(lean / 0.9, (z - 17) / 3.8) <= 1 ? pink : white;
        if (inBall(abs(rx), y, z, 2.6, 7, 1, 2, 2.4, 1.6)) return white;
        if (inBall(rx, y, z, 0, 3, 3.5, 4.2, 3.8, 4)) return '#e2dcd8';
        // 前面右邊：藍色小鳥
        const bx = x - 8.5, blue = '#3d9be6', orange = '#f7902a';
        if (bend(bx, y, z, [[0, 7.5, 9.5], [0, 9.5, 9]], 1.7, 0.6)) return orange;
        if (inBall(bx, y, z, 0, 4, 10.5, 4.2, 4, 4)) {
          if (y > 6) { const e = eye(bx, z, 2, 12, false); if (e) return e; }
          return blue;
        }
        if (bend(bx, y, z, [[0, 3, 14], [1, 2, 16.5]], 1)) return '#2566b8';
        if (inBall(abs(bx), y, z, 4.6, 3, 5.5, 1.6, 3, 2.8)) return '#2566b8'; // 翅膀
        if (inBall(bx, y, z, 0, 3, 5, 4.4, 4.2, 4.2)) return y > 4 ? '#ffd45a' : blue;
        if (z <= 1 && abs(abs(bx) - 2) <= 1 && y >= 3 && y <= 8) return orange;
        // 後面中間：大熊
        const fur = '#8d5a37', deep = '#74482c', pale = '#d9ab74';
        if (inBall(x, y, z, 0, 1.8, 19, 3.4, 2.6, 2.6)) return y > 3 && z >= 20 && abs(x) <= 1 ? INK : pale;
        if (inBall(x, y, z, 0, -3, 21, 6.8, 5.4, 6)) {
          if (y > 0) { const e = eye(x, z, 3, 22.5, false); if (e) return e; }
          return fur;
        }
        const ear = hypot(abs(x) - 5.3, z - 25.8);
        if (ear <= 2.7 && abs(y + 3) <= 1.5) return y > -3 && ear < 1.4 ? pale : deep;
        if (inBall(x, y, z, 0, -3.5, 8, 6.5, 5, 9)) return fur;
        return inBall(abs(x), y, z, 3.5, -2, 1.5, 2.8, 4, 2.5) ? deep : null;
      },
    },
  });
}
