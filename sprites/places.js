// 自然景物、建築和場所。
{
  const within = (v, low, high) => v >= low && v <= high;
  const cube = (x, y, z, x0, x1, y0, y1, z0, z1) => within(x, x0, x1) && within(y, y0, y1) && within(z, z0, z1);
  // 幾顆扁球拼成的雲
  const cloud = (x, y, z, cx, cy, cz, s) => inBall(x, y, z, cx, cy, cz + s, 4.6 * s, 3.4 * s, 4.4 * s)
    || inBall(x, y, z, cx - 4.6 * s, cy, cz, 3.6 * s, 3 * s, 3 * s)
    || inBall(x, y, z, cx + 4.6 * s, cy, cz, 3.8 * s, 3 * s, 3.2 * s);
  // 往外放射的光芒（直立在 x-z 平面）：越外面越細
  const rays = (dx, dz, from, to, wide) => {
    const r = hypot(dx, dz);
    if (!within(r, from, to)) return false;
    const off = abs(((atan2(dz, dx) / PI * 4 + 8.5) % 1) - 0.5) * PI / 4 * r;
    return off <= wide * (1 - (r - from) / (to - from) * 0.65);
  };

  // 五角星，一個尖角朝上
  const star = (dx, dz, inner, outer) => {
    const tip = abs(((atan2(dz, dx) / PI + 1.5) * 2.5 + 10) % 1 - 0.5) * 2;
    return hypot(dx, dz) <= inner + (outer - inner) * tip ** 1.6;
  };

  // 房間：地板加兩面矮牆。牆放在 x 最大側和 y 最小側，開場角度才看得到裡面。
  const room = (ground, wall, trim, inside) => ({
    swing: true, start: -0.6, // 轉到背面只看得到牆
    size: [29, 29, 19],
    at(x, y, z) {
      if (z < 2) return ground(x, y);
      const thing = inside(x, y, z);
      if (thing) return thing;
      if ((x >= 13 || y <= -13) && z <= 14) return z === 14 ? trim : wall(x, y, z);
      return null;
    },
  });
  // 後牆上的窗：白框、藍天、十字窗格
  const windowOn = (u, z, cu, half, z0, z1) => {
    if (!within(u - cu, -half, half) || !within(z, z0, z1)) return null;
    if (abs(u - cu) === half || z === z0 || z === z1 || u === cu) return '#ffffff';
    return '#7fc8ee';
  };

  const flowerColors = ['#e5483f', '#f7d52e', '#f78fbf', '#a066d6', '#ffffff', '#f58220'];

  Object.assign(SPRITES, {
    sun: {
      size: [29, 9, 29],
      at(x, y, z) {
        const Z = z - 14;
        if (inBall(x, y, z, 0, 0, 14, 9, 4.6, 9)) {
          if (!inBall(x, abs(y) + 1, z, 0, 0, 14, 9, 4.6, 9)) { // 前後兩面都有笑臉
            if (abs(abs(x) - 3) <= 0.5 && within(Z, 1, 3)) return '#4a3220';
            if (within(hypot(x, Z - 1), 4.2, 5.6) && Z <= -2) return '#a8461e';
            if (hypot(abs(x) - 5.8, Z + 1.2) < 1.3) return '#f58a4a';
          }
          return '#ffd62e';
        }
        return abs(y) <= 1 && rays(x, Z, 10.6, 14.4, 2.6) ? '#ff9d1f' : null;
      },
    },

    moon: {
      size: [29, 7, 27],
      at(x, y, z) {
        const dx = x + 3, dz = z - 13;
        if (abs(y) <= 2 && hypot(dx, dz) <= 13.2 && hypot(dx - 7, dz - 3.5) > 10.6) {
          return '#ffdc55';
        }
        return abs(y) <= 1 && star(x - 7.5, z - 13, 2.6, 6.8) ? '#fff29a' : null;
      },
    },

    flower: {
      size: [23, 13, 30],
      at(x, y, z) {
        const Z = z - 21;
        // 花心和六片圓花瓣
        if (hypot(x, Z) <= 3.8 && within(y, -1, 2)) return (x + z) % 3 ? '#ffd02e' : '#f0a81c';
        if (within(y, -1, 1)) {
          for (let i = 0; i < 6; i++) {
            const turn = i * PI / 3;
            if (hypot(x - Math.cos(turn) * 6, Z - Math.sin(turn) * 5.6) <= 3.5) return i % 2 ? '#f78fbf' : '#ffb0d2';
          }
        }
        if (z < 6) {
          const r = hypot(x, y);
          if (z >= 4) return r <= 6.2 ? (z === 5 && r <= 4.6 ? '#6b4a31' : '#e07a45') : null;
          return r <= 3.8 + z * 0.35 ? '#c9633a' : null;
        }
        if (abs(x) <= 1 && abs(y) < 1 && z < 18) return '#4fae45';
        if (abs(y) <= 1) {
          const along = (abs(x) - 5.5) * 0.9 + (z - 9) * 0.44;
          const across = (z - 9) * 0.9 - (abs(x) - 5.5) * 0.44;
          if (hypot(along / 4.8, across / 1.9) <= 1) return '#3f9a3c';
        }
        return null;
      },
    },

    rose: {
      size: [21, 21, 30],
      at(x, y, z) {
        const r = hypot(x, y), turn = atan2(y, x);
        if (z >= 17) {
          const up = 15 + (z - 17) * 1.2; // 花頭壓扁一點，把高度讓給花莖
          // 一圈包一圈的花瓣：裡面的比較高，圈與圈之間留縫
          const wave = k => abs(Math.sin(turn * 2.5 + k));
          const outer = up <= 17 ? 4 + (up - 15) * 2.2 : 9.4 + (up > 22 ? (up - 22) * 0.35 : 0);
          if (r <= outer && up <= 21 + wave(0) * 3.4) {
            if (r > 7.2) return up >= 20 + wave(0) * 3.4 ? '#e0384f' : '#a80f2a';
            if (up <= 20) return '#7d0a1f';
          }
          if (within(r, 4.2, 6.4) && up <= 24 + wave(2) * 2.6) return up >= 23 + wave(2) * 2.6 ? '#e8455a' : '#b8122f';
          if (r < 3.6 && up <= 28.2 - r * 0.3) {
            if (up < 26) return '#960c26';
            return (turn / PI + 1 + r * 0.55) % 1 < 0.35 ? '#70071a' : '#d42a45'; // 花心的漩渦
          }
          if (r <= 4.2 && up <= 22) return '#7d0a1f';
          return null;
        }
        if (z >= 15 && r <= (z - 14) * 2.6) return '#3f8f3a';
        if (r < 1.5) return '#2f7a35';
        // 刺：三角形，尖端朝上外側
        for (const [level, side] of [[3, -1], [7, 1], [12, 1], [13, -1]]) {
          const out = x * side;
          if (abs(y) < 1 && within(out, 2, 4) && within(z - level, (out - 2) * 0.8, 2)) return '#d9b36a';
        }
        const lx = x + 5.5, lz = z - 9 + lx * 0.3;
        if (abs(y) <= 1 && hypot(lx / 4.4, lz / 2.2) <= 1) return '#4c9c45';
        const rx = x - 5.5, rz = z - 3 - rx * 0.3;
        return abs(y) <= 1 && hypot(rx / 4.4, rz / 2.2) <= 1 ? '#4c9c45' : null;
      },
    },

    fire: {
      size: [27, 27, 28],
      at(x, y, z) {
        // 四根交叉的木柴，兩端露出淺色年輪
        for (let i = 0; i < 4; i++) {
          const turn = i * PI / 4 + 0.2, c = Math.cos(turn), s = Math.sin(turn);
          const along = x * c + y * s, across = y * c - x * s, up = z - (i % 2 ? 3 : 2);
          if (abs(along) <= 13 && hypot(across, up) <= 2.3) {
            if (abs(along) > 11.8) return hypot(across, up) < 1 ? '#a8713f' : '#e3b778';
            return i % 2 ? '#8a5230' : '#6e3f26';
          }
        }
        if (z < 3) return null;
        const flame = (cx, cy, wide, tall, lean) => {
          const t = (z - 3) / tall;
          if (t > 1) return false;
          const half = wide * (t < 0.3 ? 0.75 + t * 0.83 : (1 - t) / 0.7);
          return hypot(x - cx - Math.sin(t * 4.2) * lean, y - cy) <= half + 0.35;
        };
        if (!flame(0, 0, 5.8, 24, 2.4) && !flame(-7.5, 2, 3.4, 17, -2.2) && !flame(7.5, -1, 3.6, 19, 2.4) && !flame(1, 6, 3.2, 10, 1.2) && !flame(-1, -6, 3.4, 13, -1.2)) return null;
        const heat = hypot(x * 1.5, (z - 6) * 0.85);
        if (heat < 7) return '#fff27a';
        if (heat < 11.5) return '#ffc21f';
        return z > 19 ? '#e8361f' : '#ff7a1a';
      },
    },

    sky: {
      size: [29, 9, 24],
      at(x, y, z) {
        const side = abs(y);
        if (cloud(x, side, z, -5, 1.5, 6, 1.2) || cloud(x, side, z, 8, 1.5, 14, 0.9)) return '#ffffff';
        if (side <= 2) {
          if (hypot(x + 8, z - 18) <= 3.3) return '#ffd62e';
        }
        if (side > 1 || abs(x) > 14 || abs(x) > 12 && z > 21 && hypot(abs(x) - 12, z - 21) > 2.4) return null;
        return z < 9 ? '#b4e2fb' : '#7cc4f2';
      },
    },

    river: {
      size: [29, 29, 14],
      at(x, y, z) {
        const middle = Math.sin(y / 4.4) * 6;
        const from = x - middle;
        // 木拱橋
        if (within(y, -7, -3) && abs(from) <= 8) {
          const arch = 6 + 3 * (1 - (from / 8) ** 2);
          if (within(z, arch - 1.4, arch)) return floor(x + 30) % 2 ? '#d9a05c' : '#b9793f';
          if ((y === -7 || y === -3) && within(z, arch, arch + 2)) return '#c8432f';
        }
        if (abs(from) <= 5.4) {
          if (z > 3) return null;
          if (z < 2) return '#8a6a45';
          if (abs(from) > 4.4) return '#d4f1ff';
          return z === 3 && (floor(y + 30) + floor(from + 30) * 3) % 9 === 0 ? '#d4f1ff' : '#2f8fe8';
        }
        if (z <= 3) return '#8a6a45';
        if (z <= 5) return (floor(x / 2) + floor(y / 2)) % 4 === 0 ? '#5aa844' : '#6dbd50';
        for (const [tx, ty] of [[-11, -11], [11, -11]]) {
          if (hypot(x - tx, y - ty) < 1 && z <= 8) return '#7a5236';
          if (inBall(x, y, z, tx, ty, 10, 2.8, 2.8, 3.2)) return '#3b8a3f';
        }
        for (const [fx, fy, c] of [[11, 9, '#f78fbf'], [8, 12, '#f7d52e'], [-11, 8, '#ffffff'], [-9, 2, '#f7d52e']]) {
          if (z === 6 && hypot(x - fx, y - fy) < 1.5) return c;
        }
        return null;
      },
    },

    sea: {
      size: [29, 29, 29],
      at(x, y, z) {
        // 帆船
        const keel = z - 8;
        if (within(keel, 0, 4) && abs(x) <= 7 + keel * 1.2 && abs(y) <= 2 + keel * 0.6 - max(0, abs(x) - 6) * 0.7) {
          return keel === 4 ? '#f6f1e4' : keel === 2 ? '#e5483f' : '#8a4a2a';
        }
        if (abs(x) < 1 && abs(y) < 1 && within(z, 12, 27)) return '#8a5736';
        if (abs(y) < 1) {
          if (within(z, 14, 26) && within(x, 1, (26 - z) * 0.95 + 1)) return '#ffffff';
          if (within(z, 14, 22) && within(x, -(22 - z) * 1.1 - 2, -2)) return '#ffe9b0';
          if (within(z, 27, 28) && within(x, -4, -1)) return '#e5483f';
        }
        // 一道道往前滾的浪
        const wave = Math.sin(y * 0.62 + Math.sin(x * 0.3) * 1.6);
        const top = 6 + wave * 2.6;
        if (z > top) return null;
        if (wave > 0.72 && z > top - 1.3) return '#ffffff';
        if (z < 3) return '#1f5fae';
        return wave < -0.3 ? '#2673cc' : '#3796e6';
      },
    },

    beach: {
      size: [29, 29, 27],
      at(x, y, z) {
        const shore = 4.5 + Math.sin(x / 3.4) * 2;
        if (y > shore) {
          if (z > 2) return null;
          if (y < shore + 1.6 || within(y - shore, 5, 6) && floor(x + 30) % 7 < 4) return '#ffffff';
          return '#2f9fe0';
        }
        if (z <= 3) return (floor(x) * 7 + floor(y) * 3 + 200) % 11 === 0 ? '#e0bd70' : '#f4d68c';
        // 椰子樹
        const trunk = -9.5 + ((z - 4) / 17) ** 2 * 4;
        if (z <= 21 && hypot(x - trunk, y + 7) <= 1.5) return z % 3 ? '#a8713f' : '#8a5730';
        const lx = x + 5.5, ly = y + 7, far = hypot(lx, ly);
        const leaf = abs(((atan2(ly, lx) / PI * 3 + 6.5) % 1) - 0.5) * PI / 3 * far;
        if (far <= 9 && leaf <= 2.3 * (1 - far / 12) + 0.5 && abs(z - (23 - (far - 3) ** 2 * 0.12)) <= 1.1) return far < 5 ? '#3f9a3c' : '#56b84a';
        if (inBall(x, y, z, -5.5, -5.6, 20.5, 1.7) || inBall(x, y, z, -3.6, -7, 20.5, 1.7)) return '#7a4a28';
        // 陽傘
        const ux = x - 7, uy = y + 3, r = hypot(ux, uy);
        if (r <= 7.6 && within(z, 14 - (r / 7.6) ** 2 * 4, 16 - (r / 7.6) ** 2 * 4)) return slice(ux, uy, 8) % 2 ? '#ffffff' : '#e5483f';
        if (r < 0.8 && z <= 17) return '#c9ced8';
        // 海星
        if (z === 4 && star(x + 1, y - 0.5, 1.8, 4.8)) return '#f26a2e';
        if (inBall(x, y, z, 9, 2, 5.5, 2.4)) return slice(x - 9, y - 2, 6) % 2 ? '#f7d52e' : '#3f8fd6';
        return null;
      },
    },

    rainy: {
      size: [27, 17, 29],
      at(x, y, z) {
        if (cloud(x, y, z, 0, 0, 20, 1.4) && z >= 18) return z < 21 ? '#8c97ab' : '#b3bccd';
        // 水窪和漣漪
        if (z < 2) {
          const r = hypot(x / 12.5, y / 7.8);
          if (r > 1) return null;
          return z === 1 && (within(r, 0.42, 0.56) || within(r, 0.82, 0.92)) ? '#a9dcff' : '#3579c4';
        }
        for (const [dx, dy, dz] of [[-8, 0, 11], [-4, 4, 5], [0, -1, 12], [4, 3, 7], [8, -1, 13], [-5, -4, 14], [5, -4, 3], [0, 5, 14], [-10, 2, 3], [10, 2, 6]]) {
          const h = z - dz;
          if (within(h, 0, 4) && hypot(x - dx, y - dy) <= (h < 2 ? 1.5 : 0.8)) return '#52b4ff';
        }
        return null;
      },
    },

    sunny: {
      size: [29, 19, 29],
      at(x, y, z) {
        // 雲蓋住太陽的一角
        if (cloud(x, y, z, 6, 2.5, 15, 0.82)) return '#ffffff';
        const sx = x + 3, sz = z - 19;
        if (hypot(sx, y, sz) <= 5.6) return '#ffd62e';
        if (abs(y) < 1 && rays(sx, sz, 7, 10, 1.7)) return '#ff9d1f';
        // 開小花的草地小丘
        const top = 9.5 * (1 - (x / 14.6) ** 2 - (y / 9.6) ** 2);
        if (hypot(x / 14.4, y / 9.4) > 1 || z > max(0, top)) return null;
        if (z > top - 1) {
          const spot = (floor(x + 20) * 5 + floor(y + 20) * 11) % 37;
          if (spot === 0) return '#f78fbf';
          if (spot === 9) return '#ffffff';
        }
        return z > top - 3 ? '#6dc24a' : '#4f9e3a';
      },
    },

    windy: {
      size: [29, 15, 29],
      at(x, y, z) {
        // 被風吹彎的樹
        const trunk = -10 + (z / 18) ** 2 * 8;
        if (within(z, 2, 17) && hypot(x - trunk, y) <= 2.7 - z * 0.06) return '#80573a';
        const leaf = ['#3b8049', '#4c9850', '#5fae57'][abs(floor(x / 3) + floor(z / 2) * 2) % 3];
        if (inBall(x, y, z, -3.5, 0, 18, 6.5, 6, 5.8)) return leaf;
        // 樹葉被吹成三撮往右飄
        for (const [level, end, wide] of [[21.5, 9, 2.6], [17.5, 13, 3], [13.5, 7, 2.4]]) {
          const t = (x + 3) / (end + 3);
          if (within(t, 0, 1) && hypot(y, z - level - Math.sin(t * PI * 1.6) * 1.4) <= wide * (1 - t * 0.8) + 0.3) return leaf;
        }
        // 地上的草也倒向同一邊
        if (z < 2) return hypot(x / 14.4, y / 7) <= 1 ? '#6a9e45' : null;
        for (const gx of [-4, 1, 6, 10]) {
          if (abs(y - 3) < 1 && z <= 4 && abs(x - gx - (z - 2) * 1.2) < 1) return '#8cc657';
        }
        // 兩道尾端捲起來的風
        if (abs(y - 3) < 1) {
          for (const [from, end, level] of [[-3, 8, 7], [1, 10, 24]]) {
            if (within(x, from, end) && abs(z - level) < 0.7) return '#d4f1ff';
            const ring = hypot(x - end, z - level - 2.4);
            if (within(ring, 1.6, 3.1) && (x >= end || z > level + 2.4)) return '#d4f1ff';
          }
        }
        for (const [lx, lz, c] of [[12, 15, '#f0a030'], [7, 4, '#f0a030'], [13, 6, '#8cc657']]) {
          if (abs(y - 2) < 1 && abs(x - lx) + abs(z - lz) * 1.3 + abs(x - lx + z - lz) * 0.4 <= 2.8) return c;
        }
        return null;
      },
    },

    home: {
      size: [25, 23, 28],
      at(x, y, z) {
        const roof = 23 - abs(x) * 0.93; // 屋脊前後走向，正面看是三角形
        // 煙囪和煙
        if (cube(x, y, z, 5, 8, -5, -2, 13, 23)) return z >= 22 ? '#5a3a34' : '#a85a44';
        if (inBall(x, y, z, 7, -3.5, 25.5, 2) || inBall(x, y, z, 9.5, -3.5, 26, 1.7)) return '#e8ecf2';
        if (abs(y) <= 9 && abs(x) <= 12 && within(z, roof - 2.4, roof) && z >= 12) return z > roof - 1 && floor(y + 20) % 4 === 0 ? '#b8312b' : '#e0453a';
        if (abs(x) > 10 || abs(y) > 7 || z > (abs(y) >= 6 ? roof - 2 : 11)) return null;
        if (y === 7) {
          if (abs(x) <= 3 && z <= 8) return abs(x) === 3 || z === 8 ? '#ffffff' : x === 1 && within(z, 3, 4) ? '#f7d52e' : '#8a5230';
          const pane = windowOn(abs(x), z, 7, 2, 3, 8);
          if (pane) return pane;
          if (hypot(x, z - 15) <= 2.3) return hypot(x, z - 15) > 1.4 ? '#ffffff' : '#7fc8ee';
        }
        if (abs(x) === 10) {
          const pane = windowOn(y, z, 0, 3, 3, 8);
          if (pane) return pane;
        }
        if (y === -7) {
          const pane = windowOn(abs(x), z, 5, 2, 3, 8);
          if (pane) return pane;
        }
        return z === 0 ? '#b9a184' : '#f8e2ae';
      },
    },

    school: {
      size: [29, 17, 27],
      at(x, y, z) {
        // 旗桿在左前方
        if (abs(x + 12) < 1 && abs(y - 6) < 1 && z <= 21) return '#c9ced8';
        if (abs(y - 6) < 1 && within(x, -11, -6) && within(z, 17, 21)) return '#e5483f';
        if (hypot(x + 12, y - 6, z - 22) < 1.4) return '#f7d52e';
        // 中央鐘樓
        if (abs(x) <= 5 && within(y, -6, 4)) {
          if (z <= 19) {
            if (y === 4) {
              const clock = hypot(x, z - 15);
              if (clock <= 3.6) return x === 0 && within(z, 15, 17) || z === 15 && within(x, 0, 2) ? '#2b2e3a' : clock > 2.7 ? '#27589c' : '#ffffff';
              if (abs(x) <= 3 && z <= 7) return abs(x) === 3 || z === 7 || x === 0 ? '#ffffff' : '#8a5230';
              if (abs(x) <= 4 && z === 9) return '#3f8a5a';
            }
            if (y === -6 && abs(x) <= 2 && (within(z, 3, 7) || within(z, 12, 16))) return x === 0 ? '#ffffff' : '#7fc8ee';
            return abs(x) === 5 || z === 19 ? '#f6f1e4' : '#e9a15a';
          }
          if (z <= 26 && abs(x) <= (26 - z) * 0.85 + 0.3 && abs(y + 1) <= (26 - z) * 0.85 + 0.3) return '#3f9a62';
        }
        // 兩側教室
        if (abs(x) > 14 || !within(y, -5, 2) || z > 13) return null;
        if (z >= 12) return '#3f9a62';
        if ((y === 2 || y === -5) && abs(x) >= 6 && abs(x) <= 13 && (within(z, 2, 4) || within(z, 7, 9))) {
          if (abs(x) % 4 !== 1) return '#7fc8ee';
        }
        if (abs(x) === 14 && abs(y + 1.5) < 2 && (within(z, 2, 4) || within(z, 7, 9))) return '#7fc8ee';
        return z === 0 ? '#b9a184' : '#f6c87a';
      },
    },

    zoo: {
      size: [29, 19, 30],
      at(x, y, z) {
        // 長頸鹿站在柵欄後面，頭高過拱門
        const spot = (floor((x + 20) / 2) * 5 + floor((z + (floor((x + 20) / 2) % 2)) / 2) * 3 + floor((y + 20) / 3)) % 4 === 0;
        const coat = spot ? '#a8622a' : '#f7c844';
        if (inBall(x, y, z, 4, 4.4, 25, 1) || inBall(x, y, z, -2, 4.4, 25, 1)) return '#25303a';
        if (inBall(x, y, z, 1, 2.6, 22, 3.4, 3.2, 2.6)) return y > 3 ? '#fbe3a8' : coat; // 口鼻
        if (inBall(x, y, z, 1, 1, 24.5, 4.4, 3.4, 3.4)) return coat;
        if (abs(abs(x - 1) - 2) < 0.6 && abs(y) < 1 && within(z, 26, 29)) return z >= 28 ? '#6b4a31' : '#f7c844';
        if (abs(y) < 1 && hypot((abs(x - 1) - 5.3) / 2.4, (z - 25.5 - (abs(x - 1) - 5) * 0.4) / 1.3) <= 1) return '#f7c844';
        if (within(z, 9, 23) && hypot(x - 1, y + 0.5) <= 2.6) return coat;
        if (inBall(x, y, z, 1, -3, 9, 5.5, 5.5, 4.2)) return coat;
        if (abs(abs(x - 1) - 3.5) <= 1 && abs(abs(y + 3) - 3) <= 1 && z < 7) return z < 2 ? '#6b4a31' : '#f7c844';
        // 正面的拱門和柵欄
        if (within(y, 6, 8)) {
          const arch = hypot(x, (z - 11) * 1.4);
          if (abs(abs(x) - 9.5) <= 1.5 && z <= 11) return z % 6 === 0 ? '#2f7a4a' : '#3f9a62';
          if (z >= 11 && within(arch, 8, 11.4)) return y === 8 && within(arch, 9.2, 10.2) && slice(x, z - 11, 24) % 2 ? '#f7d52e' : '#3f9a62';
        }
        if (y === 7 && abs(x) > 10) {
          if (z === 3 || z === 7) return '#a86c36';
          if (abs(x) % 2 === 1 && z <= 9) return '#c98a4b';
        }
        return z === 0 && abs(x) <= 14 && abs(y) <= 9 ? (abs(x) < 6 && y > 3 ? '#d9c48a' : '#6dbd50') : null;
      },
    },

    park: {
      size: [29, 25, 23],
      at(x, y, z) {
        if (z < 2) return abs(x) < 3 && y > 8 ? '#d9c48a' : '#6dbd50';
        // 溜滑梯（在前面，左邊爬梯、右邊滑下來）
        if (within(y, 3, 9)) {
          const wall = y === 3 || y === 9;
          if (within(x, -9, -4) && within(z, 11, 12)) return '#3f8fd6';
          if (within(x, -9, -4) && wall && (z === 16 || (x === -9 || x === -4) && z < 16)) return '#f7d52e';
          if (within(x, -14, -10) && abs(z - (x + 14) * 2.4 - 2) <= 1.3) return wall ? '#f7d52e' : floor(z) % 3 === 0 ? '#c9ced8' : null;
          const slide = x < -3 ? 12 : x > 9 ? 3 : 3 + 9 * (1 - (x + 3) / 12) ** 1.5;
          if (within(x, -3, 13)) {
            if (within(y, 4, 8) && within(z, slide - 1.5, slide)) return '#e5483f';
            if (wall && within(z, slide - 1.5, slide + 1.8)) return '#f58220';
          }
        }
        // 鞦韆（右後方）
        if (within(y, -10, -4)) {
          const leg = abs(abs(y + 7) - (19 - z) * 0.18) < 0.8;
          if ((abs(x - 0) < 1 || abs(x - 13) < 1) && z <= 19 && leg) return '#3f8fd6';
          if (y === -7 && within(x, 0, 13) && within(z, 18, 20)) return '#3f8fd6';
          if (within(y, -8, -6) && within(x, 3, 10) && within(z, 5, 6)) return '#e5483f';
          if (y === -7 && (x === 3 || x === 10) && within(z, 7, 17)) return '#f6f1e4';
        }
        // 小樹
        if (hypot(x + 9, y + 7) < 1.6 && z <= 10) return '#7a5236';
        return inBall(x, y, z, -9, -7, 14, 5, 5, 5.5) ? (floor(x / 2) + floor(z / 2)) % 3 ? '#4c9850' : '#5fae57' : null;
      },
    },

    bank: {
      size: [27, 19, 29],
      at(x, y, z) {
        // 立在正面三角牆上的大金幣，兩面都有錢幣記號
        const coin = hypot(x, z - 21);
        if (within(y, 7, 9) && coin <= 7.2) {
          if (coin > 5.6) return '#e0a92e';
          if (y !== 8) {
            const s = abs(x) <= 2 && (z === 24 || z === 21 || z === 18) || x === -3 && within(z, 22, 23) || x === 3 && within(z, 19, 20) || x === 0 && within(z, 16, 26);
            if (s) return '#8a5a10';
          }
          return '#ffd84a';
        }
        if (abs(y) <= 8 && within(z, 17, 22) && abs(x) <= (22 - z) * 2.6 + 0.5) return abs(y) === 8 && z > 17 ? '#b8bfd0' : '#8e98ae';
        if (abs(x) <= 13 && abs(y) <= 8 && within(z, 14, 16)) return z === 15 ? '#c9c2ae' : '#f2eee2';
        // 柱子
        for (const cx of [-10.5, -3.5, 3.5, 10.5]) {
          if (hypot(x - cx, y - 6) <= 1.9 && within(z, 3, 13)) return z === 3 || z === 13 ? '#d8d2c0' : '#ffffff';
        }
        if (abs(x) <= 12 && within(y, -7, 2) && within(z, 3, 13)) {
          if (y === 2 && abs(x) <= 2 && z <= 10) return '#6e4a2c';
          return '#c9c2ae';
        }
        if (z < 3) return abs(x) <= 13 && y >= -8 && y <= 9 - z ? (z === 1 ? '#b7b0a0' : '#dcd6c6') : null;
        return null;
      },
    },

    shop: {
      size: [29, 17, 27],
      at(x, y, z) {
        // 裝滿東西的購物車：輪子、鐵籃、把手、堆高的商品
        for (const wx of [-6, 7]) {
          const wheel = hypot(x - wx, z - 2.5);
          if (abs(abs(y) - 5) <= 1 && wheel <= 2.8) return wheel < 1.1 ? '#c9ced8' : '#4a5064';
          if (abs(abs(y) - 5) < 1 && abs(x - wx) < 1 && within(z, 5, 8)) return '#c9ced8';
        }
        if (within(x, -8, 9) && abs(abs(y) - 5) < 1 && z === 6) return '#c9ced8';
        const left = -7 - (z - 8) * 0.28, right = 8 + (z - 8) * 0.4;
        if (within(z, 8, 17) && within(x, left, right) && abs(y) <= 6) {
          const face = abs(y) === 6, end = x < left + 1 || x > right - 1;
          if (face || end || z === 8) {
            const bar = z === 17 || z === 8 || z === 12 || face && end || (face ? floor(x + 20) % 3 === 0 : floor(y + 21) % 3 === 0);
            return bar ? '#eef1f7' : '#646c84';
          }
        }
        if (abs(y) <= 6 && x < -9 && x >= -14 && within(z, 19, 20) && (abs(y) >= 5 || x === -14)) return x === -14 ? '#e5483f' : '#c9ced8';
        if (abs(abs(y) - 5.5) < 1 && within(z, 17, 20) && abs(x + 9.5 + (z - 17) * 0.3) < 1) return '#c9ced8';
        // 籃子裡的商品
        if (cube(x, y, z, -6, 9, -4, 4, 14, 15)) return '#d9a566';
        if (cube(x, y, z, -8, -3, -3, 3, 15, 24)) return z > 21 ? '#f7d52e' : within(z, 18, 20) ? '#ffffff' : '#3f8fd6';
        if (inBall(x, y, z, 2, 2, 19, 3.8)) return '#e5483f';
        if (abs(x - 2) < 1 && abs(y - 2) < 1 && within(z, 22, 24)) return '#3aa648';
        if (inBall(x, y, z, 8, 0, 19, 3.6)) return '#f58220';
        if (inBall(x, y, z, 3, -3, 20, 2.6, 2.6, 5.5)) return '#5fb24a';
        return null;
      },
    },

    garden: {
      size: [29, 27, 14],
      at(x, y, z) {
        const ax = abs(x), ay = abs(y);
        // 尖頭白柵欄圍一圈，正面中間留門口
        const onX = ax === 14 && ay <= 13, onY = ay === 13 && ax <= 14;
        if ((onX || onY) && z >= 1 && !(y === 13 && ax < 4)) {
          const along = onY ? x : y + 1;
          const picket = floor(along + 30) % 3;
          if (picket !== 2 && z <= (picket === 0 ? 7 : 6) || z === 3 || z === 5) return '#ffffff';
        }
        if (y === 13 && ax === 4 && z <= 9) return '#e8ecf2';
        if (z === 0) return ax <= 14 && ay <= 13 ? (ax < 2 ? '#d9c48a' : '#7a5236') : null;
        // 一排一排的花
        for (const [row, ry] of [[0, -8.5], [1, -3], [2, 2.5], [3, 8]]) {
          if (ax > 12 || ax < 2) continue;
          const i = floor((ax - 2) / 3.6);
          const fx = (x < 0 ? -1 : 1) * (3.6 + i * 3.8);
          const tall = 7 + (row + i) % 2;
          if (i > 2) continue;
          if (inBall(x, y, z, fx, ry, tall, 2, 2, 1.7)) return z > tall && hypot(x - fx, y - ry) < 1 ? '#ffe45c' : flowerColors[(row * 2 + (x < 0 ? 0 : 1)) % 6];
          if (abs(x - fx) < 0.7 && abs(y - ry) < 0.7 && z < tall) return '#3f8f3a';
          if (z <= 2 && abs(y - ry) < 1 && abs(x - fx) <= 1.6) return '#5fb24a';
        }
        return null;
      },
    },

    hospital: {
      size: [27, 17, 27],
      at(x, y, z) {
        // 正面和背面的大紅十字招牌
        const cross = (h, v) => abs(h) <= 1.5 && abs(v) <= 4.5 || abs(v) <= 1.5 && abs(h) <= 4.5;
        const Z = z - 18;
        if (abs(x) <= 7 && abs(y) <= 6) {
          if (z <= 25) {
            if (abs(y) === 6) {
              if (cross(x, Z)) return '#e5282f';
              if (z <= 7 && abs(x) <= 4) return abs(x) === 4 || z === 7 || x === 0 ? '#9aa4b8' : '#6cc4ee';
            }
            if (z === 25) return '#c9d2e2';
            if (within(z, 9, 10) && abs(y) === 6) return '#e5282f';
            return '#ffffff';
          }
        }
        if (abs(x) <= 13 && abs(y) <= 5 && z <= 14) {
          if (z >= 13) return '#e5282f';
          if ((abs(y) === 5 && within(abs(x), 9, 11) || abs(x) === 13 && abs(y) <= 2) && (within(z, 3, 5) || within(z, 8, 10))) return '#6cc4ee';
          return '#f1f4fa';
        }
        if (cube(x, y, z, -4, 4, 7, 8, 8, 8)) return '#e5282f'; // 入口雨遮
        return z === 0 && abs(x) <= 13 && abs(y) <= 8 ? '#aab3c4' : null;
      },
    },

    farm: {
      size: [29, 25, 26],
      at(x, y, z) {
        // 紅穀倉：折線屋頂、白色交叉大門
        const bx = x + 5, a = abs(bx);
        const top = a <= 5 ? 22 - a * 0.7 : 18.5 - (a - 5) * 2.2;
        if (a <= 9.5 && within(y, -9, 4) && z <= top) {
          if (z > top - 2) return '#6b7288';
          if (y === 4) {
            if (a <= 5 && z <= 10) return a === 5 || z === 10 || bx === 0 || abs(abs(bx - (bx < 0 ? -2.5 : 2.5)) * 2 - abs(z - 5)) < 1.2 ? '#ffffff' : '#b42a26';
            if (a <= 3 && within(z, 13, 17)) return a === 3 || z === 13 || z === 17 || bx === 0 ? '#ffffff' : '#f4c93c';
          }
          if (abs(bx) === 9 && (y === 4 || y === -9)) return '#ffffff';
          return '#d8352f';
        }
        // 筒倉
        const silo = hypot(x - 9.5, y + 3);
        if (silo <= 4.4 && z <= 19) return z % 5 === 4 ? '#8d95a5' : '#d5dae6';
        if (inBall(x, y, z, 9.5, -3, 19, 4.6, 4.6, 5) && z > 19) return '#e5483f';
        // 前面的田和稻草捆
        if (cube(x, y, z, 4, 8, 6, 9, 1, 4)) return floor(x) % 2 ? '#f4c93c' : '#e0a92e';
        if (abs(x) > 14 || !within(y, -11, 12)) return null;
        if (z === 0) return y > 4 ? '#8a5a35' : '#6dbd50';
        if (z <= 2 && y > 5 && floor(y) % 3 === 0 && floor(x + 20) % 2 === 0 && !within(x, -10, 0)) return '#7ecb45';
        return null;
      },
    },

    room: room(
      (x) => floor((x + 30) / 4) % 2 ? '#c98f55' : '#dba468',
      () => '#f5e3ae',
      '#c9a86a',
      (x, y, z) => {
        if (y === -13) {
          const pane = windowOn(x, z, -4, 6, 5, 12);
          if (pane) return pane;
        }
        if (y === -12 && (within(x, -13, -11) || within(x, 3, 5)) && within(z, 4, 13)) return '#e5483f'; // 窗簾
        if (x === 13 && within(y, -3, 5) && within(z, 7, 12)) return y === -3 || y === 5 || z === 7 || z === 12 ? '#8a5230' : z < 9.5 ? '#5fb24a' : '#8fd3ea';
        // 圓桌和兩張椅子
        const r = hypot(x + 2, y - 3);
        if (z === 7 && r <= 6 || z === 6 && r <= 6) return '#8a5230';
        if (z < 6 && r <= 1.4) return '#6e3f26';
        if (within(z, 8, 9) && hypot(x + 2, y - 3) <= 1.6) return '#e07a45';
        if (inBall(x, y, z, -2, 3, 11.5, 2.4)) return '#4c9c45';
        for (const side of [-1, 1]) {
          const cx = x + 2 - side * 9;
          if (abs(cx) <= 2 && abs(y - 3) <= 2.5) {
            if (z === 5) return '#3f8fd6';
            if (z < 5) return abs(cx) === 2 && abs(y - 3) >= 2 ? '#27589c' : null;
            if (cx === side * 2 && z <= 11) return '#3f8fd6';
          }
        }
        if (z === 2 && r <= 11) return r > 9 ? '#f7d52e' : r > 5 ? '#e8775f' : '#f6b8a0';
        return null;
      },
    ),

    kitchen: room(
      (x, y) => (floor((x + 30) / 4) + floor((y + 30) / 4)) % 2 ? '#e8a25c' : '#f9e6c0',
      (x, y, z) => z >= 9 && z <= 12 && (floor(x + 30) % 4 === 0 || floor(y + 30) % 4 === 0) ? '#d8e6c0' : '#b9d98c',
      '#7fa858',
      (x, y, z) => {
        // 高冰箱在後牆左邊
        if (cube(x, y, z, -13, -6, -12, -7, 2, 18)) {
          if (y === -7) {
            if (z === 12) return '#8d95a5';
            if (x === -7 && (within(z, 13, 16) || within(z, 7, 10))) return '#4a5064';
          }
          return '#eef6ff';
        }
        // 流理台沿後牆
        if (cube(x, y, z, -5, 12, -12, -7, 2, 8)) {
          if (z === 8) return within(x, -4, 4) && within(y, -11, -8) ? '#3fa8ea' : '#8d95a5';
          return y === -7 && ((x + 25) % 6 === 0 || z === 6) ? '#8a5230' : '#c98a4b';
        }
        if (abs(x) < 1 && y === -12 && within(z, 9, 13) || abs(x) < 1 && z === 13 && within(y, -11, -9) || x === 0 && y === -9 && z === 12) return '#eef1f7'; // 水龍頭
        // 爐台和鍋子沿右牆
        if (cube(x, y, z, 6, 12, -6, 6, 2, 8)) {
          if (x === 6) return abs(y) <= 4 && within(z, 3, 6) ? (abs(y) === 4 || z === 6 ? '#c9ced8' : '#3b4050') : z === 7 && (y + 20) % 3 === 0 ? '#e5483f' : '#dfe3ec';
          return z === 8 ? '#3b4050' : '#dfe3ec';
        }
        const pot = hypot(x - 9, y - 2.5);
        if (pot <= 3.3 && within(z, 9, 13)) return z === 13 ? '#c9ced8' : '#e5483f';
        if (pot < 1 && z === 14) return '#2b2e3a';
        if (abs(y - 2.5) < 1 && within(x, 4, 5) && z === 11) return '#2b2e3a';
        const pan = hypot(x - 9, y + 3.5);
        if (pan <= 2.6 && z === 9) return pan < 1 ? '#f7d52e' : '#ffffff';
        return null;
      },
    ),

    bathroom: room(
      (x, y) => (floor((x + 30) / 4) + floor((y + 30) / 4)) % 2 ? '#4a9fd8' : '#f4faff',
      (x, y, z) => (floor((x + y + 60) / 3) + floor(z / 3)) % 2 ? '#8ccdf0' : '#e8f6ff',
      '#2f7fbf',
      (x, y, z) => {
        // 浴缸：靠後牆，裝水、泡泡、黃色小鴨
        const inTub = cube(x, y, z, -13, 4, -12, -1, 3, 9);
        if (inTub) {
          const rim = x <= -12 || x >= 3 || y <= -11 || y >= -2;
          if (rim) return '#ffffff';
          if (z <= 8) return '#4fc0ee';
        }
        for (const [bx, by, br] of [[-10, -8, 2.8], [-8, -4, 2], [-6, -9, 2.2], [-11, -4, 1.7]]) {
          if (inBall(x, y, z, bx, by, 9, br)) return '#ffffff';
        }
        if (inBall(x, y, z, 0, -5, 11.5, 1.6)) return y > -4 && x === -1 ? '#2b2e3a' : '#ffd62e';
        if (inBall(x, y, z, 0, -6, 9, 2.6, 2.6, 2)) return '#ffd62e';
        if (x === 2 && y === -5 && z === 11) return '#f58220';
        if (z === 2 && (x === -12 || x === 3) && (y === -11 || y === -2)) return '#f7c844';
        // 蓮蓬頭
        if (x === -11 && y === -12 && within(z, 10, 16) || x === -11 && within(y, -11, -9) && z === 16) return '#8d95a5';
        if (inBall(x, y, z, -11, -8, 15, 2, 2, 1)) return '#8d95a5';
        // 馬桶靠右牆
        if (cube(x, y, z, 10, 12, 2, 9, 2, 12)) return z === 12 ? '#c9d2e2' : '#ffffff';
        const bowl = hypot((x - 6) / 4.2, (y - 5.5) / 3.6);
        if (z === 7 && bowl <= 1) return bowl > 0.62 ? '#ffffff' : '#6fd0f0';
        if (within(z, 2, 6) && bowl <= 0.45 + z * 0.08) return '#f4f7ff';
        // 洗手台和鏡子靠後牆右邊
        if (y === -12 && within(x, 6, 12) && within(z, 9, 14)) return x === 6 || x === 12 || z === 9 || z === 14 ? '#f7c844' : x + z === 20 || x + z === 19 ? '#ffffff' : '#a8e2f5';
        if (cube(x, y, z, 6, 12, -11, -7, 6, 7)) return z === 7 && within(x, 7, 11) && within(y, -10, -8) ? '#6fd0f0' : '#ffffff';
        if (within(x, 8, 10) && within(y, -11, -9) && within(z, 2, 5)) return '#e8ecf2';
        return null;
      },
    ),

    bedroom: room(
      (x, y) => floor((y + 30) / 4) % 2 ? '#b9793f' : '#c98a4b',
      (x, y, z) => (floor((x + 30) / 5) + floor((y + 30) / 5) + floor(z / 5)) % 2 ? '#c5b3ea' : '#b7a3e2',
      '#8a6fc0',
      (x, y, z) => {
        // 大床：床頭靠後牆
        if (cube(x, y, z, -8, 7, -12, -11, 2, 13)) return z === 13 || x === -8 || x === 7 ? '#8a5230' : '#a86c36';
        if (cube(x, y, z, -8, 7, 9, 10, 2, 7)) return '#8a5230';
        if (cube(x, y, z, -5, 4, -10, -5, 8, 10) && !(z === 10 && (x === -5 || x === 4 || y === -10 || y === -5))) return '#ffffff';
        if (cube(x, y, z, -8, 7, -10, 8, 3, 7)) {
          if (y < -3) return '#eef2fa';
          if (y <= -2) return '#ffffff';
          return z >= 3 && (floor((x + 30) / 4) + floor((y + 30) / 4)) % 2 ? '#f7d52e' : '#e5483f';
        }
        if (cube(x, y, z, -8, 7, -2, 8, 8, 8)) return (floor((x + 30) / 4) + floor((y + 30) / 4)) % 2 ? '#f7d52e' : '#e5483f';
        // 床頭櫃和檯燈
        if (cube(x, y, z, -14, -10, -12, -8, 2, 6)) return y === -8 && x === -12 && z === 4 ? '#f7d52e' : '#8a5230';
        if (abs(x + 12) < 1 && abs(y + 10) < 1 && within(z, 7, 11)) return '#eef1f7';
        if (within(z, 12, 15) && max(abs(x + 12), abs(y + 10)) <= (z > 13 ? 1.5 : 2.5)) return z === 12 ? '#ff9d1f' : '#ffe45c';
        // 右牆的夜窗
        if (x === 13) {
          if (within(y, -1, 9) && within(z, 6, 12)) {
            if (y === -1 || y === 9 || z === 6 || z === 12) return '#ffffff';
            return hypot(y - 4, z - 9) < 2.3 && hypot(y - 5, z - 10) > 1.8 ? '#ffe45c' : '#2f4f9a';
          }
        }
        // 床邊小地墊
        if (z === 2 && hypot((x - 11) / 2.5, (y - 4) / 5) <= 1) return '#6dbd50';
        return null;
      },
    ),

    party: {
      size: [29, 19, 29],
      at(x, y, z) {
        // 彩旗掛在兩根柱子中間
        if (abs(abs(x) - 13) < 1 && abs(y + 5) < 1 && z <= 25) return '#c9ced8';
        const string = 24 - 3 * (1 - (x / 13) ** 2);
        if (abs(y + 5) < 1 && abs(x) <= 13) {
          if (abs(z - string) < 0.6) return '#f6f1e4';
          const i = floor((x + 12.5) / 5), middle = -10 + i * 5;
          if (within(i, 0, 4) && z < string && z > string - 5.5 && abs(x - middle) <= (z - string + 5.5) * 0.45) return flowerColors[[0, 1, 2, 3, 5][i]];
        }
        // 氣球
        for (const [bx, by, bz, c] of [[-11, 3, 17, '#e5483f'], [-10, -2, 10, '#3f8fd6'], [11, 3, 16, '#f7d52e'], [10, -2, 9, '#3aa648']]) {
          if (inBall(x, y, z, bx, by, bz, 3.3, 3.3, 4)) return hypot(x - bx + 1.2, z - bz - 1.8) < 1 && y > by ? '#ffffff' : c;
          if (hypot(x - bx, y - by) < 0.8 && z < bz - 3 && z >= 1) return '#d5dae6';
        }
        // 桌子和插蠟燭的蛋糕
        const r = hypot(x, y - 3);
        if (z >= 6 && z <= 8 && r <= 8.5) return z === 8 ? '#ffffff' : floor(atan2(y - 3, x) * 5 + 20) % 2 ? '#f78fbf' : '#ffffff';
        if (z < 6 && r <= 1.8) return '#8a5230';
        if (within(z, 9, 13) && r <= 5.6) return z === 13 || z === 12 && slice(x, y - 3, 14) % 2 ? '#fff6e8' : z === 10 ? '#e5483f' : '#f59ab5';
        for (const cx of [-2.5, 0, 2.5]) {
          if (abs(x - cx) < 0.8 && abs(y - 3) < 0.8) {
            if (within(z, 14, 16)) return z === 15 ? '#ffffff' : '#3f8fd6';
            if (within(z, 17, 18)) return z === 17 ? '#ff9d1f' : '#ffe45c';
          }
        }
        return z === 0 && hypot(x / 14.4, y / 9.4) <= 1 ? '#5a6fb0' : null;
      },
    },
  });
}
