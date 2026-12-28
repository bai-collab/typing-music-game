// 食物和餐具。杯碗類刻意用不同的高矮、顏色和內容物區分。
{
  // 點到線段的距離（筷子、吸管、刀叉、骨頭都用它）
  const seg = (x, y, z, [ax, ay, az], [bx, by, bz]) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t);
  };

  // 往後仰的平面：回傳 [平面上的「往上」, 離開平面的高度]，盤子和披薩斜立起來才看得清楚
  const tilt = (degrees, zc) => {
    const c = Math.cos(degrees * PI / 180), s = Math.sin(degrees * PI / 180);
    return (y, z) => [-y * c + (z - zc) * s, y * s + (z - zc) * c];
  };

  // 杯子把手：直立的半圓環
  const handle = (x, y, z, cx, cz, out, inner) => {
    const d = hypot(x - cx, z - cz);
    return x > cx && abs(y) <= 1 && d <= out && d >= inner;
  };

  const steam = (x, y, z, cx, z0, z1) => {
    const X = x - cx - Math.round(Math.sin((z - z0) * 0.75) * 1.6);
    return z >= z0 && z <= z1 && X >= 0 && X <= 1 && y >= 0 && y <= 1;
  };

  const inBox = (x, y, z, x0, x1, y0, y1, z0, z1) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;

  Object.assign(SPRITES, {
    // 高高的空馬克杯，大把手
    cup: {
      size: [29, 21, 23],
      at(mirrored, y, z) {
        const x = -mirrored; // 把手放左邊，開場角度才看得到
        const X = x + 3, r = hypot(X, y);
        if (r <= 9.6) {
          if (z >= 20) return r > 7.4 ? '#fff6e6' : null; // 杯口白邊
          if (r > 8.4) return z >= 9 && z <= 12 ? '#fff6e6' : '#8e5cc9';
          if (z < 2) return '#e4d8ee';
          return r > 7.4 ? '#e4d8ee' : null; // 裡面是空的
        }
        return handle(x, y, z, 5, 11, 8.8, 5) ? '#8e5cc9' : null;
      },
    },

    // 矮胖白杯＋碟子＋深褐色液面＋熱氣
    coffee: {
      size: [29, 29, 27],
      at(x, y, z) {
        const r = hypot(x, y);
        if (z < 2) return r <= 13.6 ? (r > 11.5 ? '#d9534a' : '#f4efe6') : null;
        if (z <= 13) {
          const R = z < 5 ? 6.5 + (z - 2) * 0.8 : 9;
          if (r <= R) {
            if (r > R - 1.5) return z === 13 ? '#ffffff' : '#f4efe6';
            if (z <= 12) return r > 5.8 ? '#b9824a' : '#5a3218';
            return null;
          }
        }
        if (handle(-x, y, z, 8, 8, 6, 3)) return '#f4efe6';
        return steam(x, y, z, -4, 16, 26) || steam(x, y, z, 2, 17, 25) ? '#cfdcdf' : null;
      },
    },

    // 茶壺為主角（左邊翹起的壺嘴、右邊把手），前面放一個小茶杯
    tea: {
      size: [29, 23, 23],
      at(x, y, z) {
        const cup = hypot(x - 7, y - 8);
        if (z <= 6 && cup <= 2.8 + z * 0.3) {
          if (cup > 2.9 || z < 2) return z === 6 ? '#3f8fd6' : '#f6f1e4';
          return z <= 5 ? '#b9c43c' : null;
        }
        const Y = y + 2, r = hypot(x, Y);
        const clay = '#c0623c', dark = '#96452c';
        if (z < 2) return r <= 6 ? dark : null;
        if (inBall(x, y, z, 0, -2, 8.5, 8.6, 8.6, 7.5)) return z === 9 ? '#f2c063' : clay;
        if (z >= 15 && z <= 17 && r <= 5.5 - (z - 15)) return dark;
        if (inBall(x, y, z, 0, -2, 19.5, 2.4)) return '#f2c063';
        if (seg(x, y, z, [-6, -2, 6], [-11, -2, 10]) <= 2 || seg(x, y, z, [-11, -2, 10], [-13.5, -2, 14]) <= 1.6) return clay; // 壺嘴
        return handle(x, Y, z, 6, 9.5, 7.6, 4.6) ? dark : null;
      },
    },

    // 寬口淺碗、橘色湯、配料、湯匙
    soup: {
      size: [29, 29, 21],
      at(x, y, z) {
        const r = hypot(x, y);
        // 湯匙：柄往右上伸出碗外
        if (seg(x, y, z, [4, 2, 10], [13, 2, 19]) <= 1.3) return '#c9ced8';
        if (inBall(x, y, z, 4, 2, 9.5, 3.4, 2.8, 1.2)) return '#e6ebf2';
        const R = z < 2 ? 7 : Math.min(13.8, 8 + sqrt(z - 2) * 2.3);
        if (z <= 10 && r <= R) {
          if (r > R - 1.6) return z === 10 ? '#3f8fd6' : z === 6 ? '#7fb8e8' : '#f6f1e4';
          if (z <= 8) return '#f0982f';
        }
        for (const [cx, cy, color] of [[-7, 1, '#e8522f'], [-2, 7, '#5fb24a'], [-3, -5, '#fff0b8'], [6, -5, '#e8522f'], [2, 8, '#fff0b8'], [-8, -5, '#5fb24a']]) {
          if (abs(x - cx) <= 1.5 && abs(y - cy) <= 1.5 && z >= 7 && z <= 10) return color;
        }
        return null;
      },
    },

    // 藍色飯碗、尖起來的白飯、筷子擱在碗前
    rice: {
      size: [29, 29, 23],
      at(x, y, z) {
        const r = hypot(x, y + 2);
        for (const sy of [11, 14]) {
          if (z <= 1 && abs(y - sy) <= 0.5 && abs(x) <= 14) return x > 8 ? '#e5483f' : '#d9a05c';
        }
        const R = z < 3 ? 6 : 7 + sqrt(z - 3) * 2.1;
        if (z <= 12 && r <= R) return z === 12 || z === 7 ? '#f6f1e4' : z === 9 && slice(x, y + 2, 16) % 2 ? '#f6f1e4' : '#2f66b8';
        if (z > 12 && z <= 22) {
          const top = 11 * sqrt(max(0, 1 - ((z - 12) / 10.6) ** 2));
          if (r <= top) return (x * 3 + y * 5 + z * 7 + 300) % 11 === 0 ? '#e6e2d4' : '#fffdf4';
        }
        return null;
      },
    },

    // 紅色拉麵碗，筷子把麵夾得高高的
    noodle: {
      size: [29, 27, 27],
      at(x, y, z) {
        const r = hypot(x, y);
        const R = z < 2 ? 7 : 7.5 + sqrt(z - 2) * 2;
        if (z <= 11 && r <= R) {
          if (r > R - 1.6) return z === 8 || z === 4 ? '#f7cf5a' : '#cc3a30';
          if (z <= 9) {
            if (hypot(x - 6, y - 4) < 3.6 && z === 9) return hypot(x - 6, y - 4) < 1.8 ? '#f59a1f' : '#fffdf4'; // 溏心蛋
            if (hypot(x + 7, y - 4) < 2.8 && z === 9) return '#5fb24a';
            return floor((y + Math.sin(x * 0.9) * 1.5 + 40) / 2) % 2 ? '#f8dc7a' : '#e2b23f';
          }
        }
        if (seg(x, y, z, [-7, 1, 22], [13, -1, 26]) <= 1.1 || seg(x, y, z, [-7, 1, 21], [13, 3, 21]) <= 1.1) return '#c07a3c';
        for (let i = 0; i < 3; i++) { // 夾起來的三條麵，中間留縫
          const wave = Math.round(Math.sin(z * 0.9 + i * 1.7));
          if (z >= 9 && z <= 22 && (x - wave + 7 - i * 3) >= 0 && (x - wave + 7 - i * 3) <= 1 && y >= 0 && y <= 2) return i % 2 ? '#ffd23c' : '#fff08c';
        }
        return null;
      },
    },

    // 寶特瓶礦泉水
    water: {
      size: [15, 15, 29],
      at(x, y, z) {
        const r = hypot(x, y);
        if (z >= 26) return r <= 3.4 ? '#2f6fe0' : null;
        if (z >= 23) return r <= 2.5 ? '#d4f0fa' : null;
        const R = z > 18 ? 6.8 - (z - 18) * 0.95 : z === 0 || z === 4 || z === 7 ? 5.8 : 6.8;
        if (r > R) return null;
        if (z >= 10 && z <= 15) return z === 12 + Math.round(Math.sin(x * 0.9)) ? '#ffffff' : '#2f7fd0';
        if (x <= -2 && x >= -3 && y > 2) return '#eafaff'; // 反光
        return z > 19 ? '#c8ecf8' : '#7fcdee';
      },
    },

    // 一杯柳橙汁：吸管、杯緣一片柳橙
    juice: {
      size: [23, 21, 28],
      at(x, y, z) {
        const d = hypot(x + 7, z - 21);
        if (d <= 5.6 && y >= 4 && y <= 6) {
          if (d > 4.4) return '#ee6c14';
          if (d > 3.1 || d < 0.9) return '#fffbea';
          return slice(x + 7, z - 21, 7) % 2 && d > 1.5 ? '#ffd650' : '#ffc226';
        }
        const r = hypot(x, y), R = 6.2 + z * 0.14;
        if (seg(x, y, z, [0, 0, 3], [7, -1, 26.5]) <= 1.3 && (z > 18 || r < R - 1.5)) return floor(z / 2) % 2 ? '#ffffff' : '#e5483f';
        if (z <= 20 && r <= R) {
          if (z < 2) return '#cfeaf2';
          if (z >= 18) return r > R - 1.3 ? '#dff4fa' : null;
          if (x >= -5 && x <= -4 && y > 3) return '#ffd98a';
          return '#fb9a1c';
        }
        return null;
      },
    },

    // 屋頂型牛奶盒，乳牛斑點
    milk: {
      size: [17, 15, 29],
      at(x, y, z) {
        const spots = [[-4, 6, 8, 3.6], [5, 6, 14, 3], [2, 6, 3, 2.6], [-7, 0, 15, 3.6], [-7, -3, 4, 3], [7, 2, 6, 3.4], [-2, -6, 12, 4]];
        const patch = () => spots.some(([cx, cy, cz, s]) => hypot(x - cx, (y - cy) * 0.8, z - cz) < s);
        if (z <= 19) {
          if (abs(x) > 7 || abs(y) > 6) return null;
          if (z >= 17) return '#3f8fd6';
          return patch() ? '#343845' : '#fbfaf5';
        }
        const roof = 6 - (z - 20) * 1.05;
        if (z <= 25) return abs(x) <= 7 && abs(y) <= max(0.6, roof) ? (z <= 21 ? '#3f8fd6' : '#5aa8e6') : null;
        return abs(x) <= 7 && y === 0 && z <= 28 ? (z === 28 ? '#dcecf7' : '#8cc4ee') : null;
      },
    },

    // 有提把的大桶沙拉油
    oil: {
      size: [19, 13, 29],
      at(x, y, z) {
        const gold = '#f4b81c';
        if (z <= 18) {
          if (abs(x) > 8 || abs(y) > 5 || abs(x) === 8 && (abs(y) === 5 || z === 0)) return null;
          if (y === 5 && abs(x) <= 6 && z >= 4 && z <= 14) {
            // 標籤上的一滴油
            const drop = z <= 8 ? hypot(x, z - 8) <= 3.2 : abs(x) <= (13.5 - z) * 0.62;
            return drop ? (x === -1 && z === 8 ? '#fff0a8' : '#e99a0c') : '#fdf8e8';
          }
          if (x === -6 && abs(y) === 5) return '#ffe071';
          return gold;
        }
        if (z <= 21) return abs(x) <= 8 - (z - 18) * 1.5 && abs(y) <= 5 - (z - 18) * 0.6 ? gold : null;
        if (hypot(x + 3, y) <= 2.6) return z <= 23 ? gold : z <= 27 ? '#d9362f' : null; // 瓶口和紅蓋子
        return handle(x, y, z, 0, 21, 7.6, 4.4) && z >= 19 ? '#d99a0a' : null;
      },
    },

    // 整個披薩缺一片，斜立著
    pizza: { swing: true,
      size: [27, 17, 26],
      at(x, y, z) {
        const [v, n] = tilt(64, 12.2)(y, z);
        const r = hypot(x, v);
        if (r > 13.2 || n < -1.4 || n > 2.6) return null;
        const angle = atan2(v, x);
        if (angle > 0.25 && angle < 1.15) return null;
        if (r > 10.8) return n < -0.5 ? '#b97a35' : r > 12 ? '#c98a3c' : '#e3a654';
        if (n > 1.6) return null;
        if (n < -0.3) return '#d59a48';
        for (const [cx, cv] of [[-6, 4], [-2, -6], [6, -4], [-7, -3], [1, 2], [-1, 8], [6, -1]]) {
          if (hypot(x - cx, v - cv) < 2.2) return '#c8362c';
        }
        for (const [cx, cv] of [[-3, 1], [3, -8], [-4, 8], [4, -2], [-9, 1]]) {
          if (hypot(x - cx, v - cv) < 1.2) return '#4f9e45';
        }
        return (x + floor(v) * 3 + 90) % 7 === 0 ? '#f6c23a' : '#fbd85a';
      },
    },

    // 格紋派皮、缺一片露出紅餡，裝在鋁盤裡
    pie: { swing: true,
      size: [29, 23, 26],
      at(x, y, z) {
        const [v, n] = tilt(48, 10.6)(y, z);
        const r = hypot(x, v);
        if (n < -3.4 || n > 4.6) return null;
        const angle = atan2(v, x), gap = angle > -1.45 && angle < -0.45;
        if (n < 0) return r <= 12 + (n + 3.4) * 0.6 ? (slice(x, v, 40) % 2 ? '#c9ced8' : '#aab2c0') : null; // 鋁盤
        if (gap) return r < 12 && n < 0.8 ? '#a81f33' : null;
        if (r > 14.2) return null;
        if (r > 11) return n > 3.8 && slice(x, v, 24) % 2 ? null : slice(x, v, 24) % 2 ? '#d8913c' : '#eeb35c'; // 捏花的派邊
        const near = angle > -1.75 && angle < -0.15; // 切口旁邊露出紅餡
        if (n > 3) { // 直的和橫的派皮條編成格子
          if (((x + 100) % 7) < 2) return '#f8d183';
          return ((floor(v) + 101) % 7) < 2 ? '#e29c48' : null;
        }
        return near || n > 1.4 ? '#cc2438' : '#e8a850';
      },
    },

    // 盤子上荷包蛋、吐司、兩根香腸
    breakfast: { swing: true,
      size: [29, 27, 23],
      at(x, y, z) {
        const [v, n] = tilt(48, 8)(y, z);
        if (n < 0 || n > 6) return null;
        const plate = hypot(x / 14.4, v / 11.6);
        if (plate > 1) return null;
        if (n < 1.8) return plate > 0.84 ? '#5aa8e6' : '#f4f1ea';
        // 吐司（後面偏左）
        const tx = x + 5, tv = v - 3;
        if (abs(tx) <= 5.5 && tv >= -5 && tv <= 3 || hypot(abs(tx) - 3, tv - 3) <= 3.4) {
          if (n <= 4) return abs(tx) > 4.3 || tv < -3.8 || tv > 4.6 ? '#a8622a' : '#f0c470';
          if (abs(tx) <= 1.5 && abs(tv) <= 1.5 && n <= 5) return '#fff08a'; // 奶油
        }
        // 荷包蛋（右上）
        if (hypot(x - 6, v - 3) < 2.7 && n <= 6) return hypot(x - 6, v - 3, (n - 2) * 0.6) < 3 ? (x === 5 && floor(v) === 4 ? '#ffe680' : '#fbb017') : null;
        if (n <= 3 && (hypot(x - 6, v - 3) < 5.6 || hypot(x - 9, v) < 3.6)) return '#ffffff';
        // 香腸
        for (const [a, b] of [[[-4, -5, 3], [7, -4, 3]], [[-3, -9, 3], [8, -8, 3]]]) {
          const d = seg(x, v, n, a, b);
          if (d <= 1.9) return (x + 40) % 4 === 0 && n > 4 ? '#8a3418' : '#c65a2c';
        }
        return null;
      },
    },

    // 盤子上牛排和蔬菜，旁邊刀叉
    dinner: { swing: true,
      size: [29, 27, 23],
      at(x, y, z) {
        const [v, n] = tilt(48, 8)(y, z);
        if (n < 0 || n > 6) return null;
        // 叉子：三根尖齒
        if (x >= -14 && x <= -10 && n <= 1.6) {
          if (v >= 3 && v <= 10 && (x + 14) % 2 === 0) return '#cdd5e2';
          if (v >= 1 && v < 3 || abs(x + 12) <= 0.5 && v >= -10 && v < 1) return '#cdd5e2';
        }
        // 刀子
        if (x >= 11 && x <= 14 && n <= 1.6) {
          if (v >= -1 && v <= 10 && x <= 13.5 - max(0, v - 6) * 0.6) return '#e6ebf2';
          if (x <= 12 && v >= -10 && v < -1) return '#8d95a5';
        }
        const plate = hypot(x / 9.6, v / 11.4);
        if (plate > 1) return null;
        if (n < 1.8) return plate > 0.82 ? '#f0c24c' : '#f4f1ea';
        // 牛排
        const steak = hypot((x + 1) / 7.2, (v + 3) / 5.4);
        if (steak <= 1 && n <= 4.5) {
          if (n <= 3.4) return '#7c3b1e';
          return steak > 0.8 ? '#8f4522' : (x + floor(v) + 60) % 5 < 2 ? '#4a2313' : '#a3552a';
        }
        for (const [cx, cv] of [[-4, 6], [0, 7]]) {
          if (hypot(x - cx, v - cv, n - 4) <= 2.8) return (x + floor(v) + floor(n) + 60) % 2 ? '#3f9a3c' : '#5cbb48';
        }
        for (const cv of [2.5, 5.5, 8]) {
          if (seg(x, v, n, [3, cv - 1, 2.5], [7, cv - 2, 2.5]) <= 1.3) return '#f5821f';
        }
        return null;
      },
    },

    // 長方形便當盒：白飯、肉、菜分格
    lunch: { swing: true,
      size: [29, 25, 23],
      at(x, y, z) {
        const [v, n] = tilt(42, 6.8)(y, z);
        if (abs(x) > 14 || abs(v) > 10.5 || n < 0 || n > 6) return null;
        const wall = abs(x) > 12 || abs(v) > 8.5;
        if (wall) return n > 4.6 ? '#f26a54' : '#c0392f';
        if (n < 1.5) return '#7a2a22';
        if (x >= -1 && x <= 0 || x > 0 && v >= -0.5 && v <= 0.8) return n <= 5 ? '#c0392f' : null;
        if (x < -1) { // 白飯和梅子
          if (hypot(x + 6.5, v) < 2.1) return n <= 5.5 ? '#d9263c' : null;
          return n <= 4.2 ? ((x * 3 + floor(v) * 5 + 90) % 9 === 0 ? '#e2ded0' : '#fffdf4') : null;
        }
        if (v > 0.8) { // 炸雞塊
          for (const [cx, cv] of [[3.5, 5], [8.5, 4.5]]) {
            if (hypot(x - cx, v - cv, (n - 3) * 0.9) <= 3.2) return (x + floor(v) * 3 + 60) % 5 ? '#a85a22' : '#d08a34';
          }
          return n <= 2 ? '#7cc24a' : null;
        }
        if (inBox(x, v, n, 1, 5, -8, -2, 0, 5)) return floor(x + v + 30) % 3 ? '#fbd23c' : '#e8a920'; // 蛋捲
        if (hypot(x - 8.5, v + 3, n - 3) <= 2.7) return '#3f9a3c';
        if (hypot(x - 8, v + 7, n - 3) <= 2) return '#f5821f';
        return n <= 2 ? '#7cc24a' : null;
      },
    },

    // 漢堡、薯條、飲料
    food: {
      size: [29, 25, 27],
      at(x, y, z) {
        // 漢堡
        const bx = x + 6, by = y - 4, r = hypot(bx, by);
        if (z <= 2 && r <= 7.6) return '#e09a42';
        if (z >= 3 && z <= 5 && r <= 8) return '#6e3218';
        if (z === 6 && abs(bx) <= 6 && abs(by) <= 6 || z === 5 && r > 7 && abs(bx) <= 6 && abs(by) <= 6) return '#ffce2e';
        if (z === 7 && r <= 7.4) return '#d9362f';
        if (z === 8 && r <= 8.4 + (slice(bx, by, 14) % 2 ? 0 : -1.4)) return '#62bd45';
        if (z >= 9 && z <= 15 && hypot(r / 8, (z - 9) / 6.4) <= 1) return z >= 12 && (bx * 5 + by * 3 + z * 7 + 200) % 13 === 0 ? '#fff0c8' : '#e89f3e';
        // 薯條
        if (x >= 3 && x <= 13 && y >= 1 && y <= 7) {
          if (z <= 9) return z >= 4 && z <= 6 ? '#ffce2e' : '#d9362f';
          const i = (x - 3) / 2, j = (y - 1) / 2;
          if (i % 1 === 0 && j % 1 === 0 && z <= 12 + (i * 5 + j * 7) % 7) return (i + j) % 2 ? '#fbd94a' : '#f0b92c';
        }
        // 飲料
        const d = hypot(x - 3, y + 7);
        if (z <= 18 && d <= 4 + z * 0.09) return z >= 7 && z <= 12 ? '#ffffff' : '#3f8fd6';
        if (z === 19 && d <= 6.2) return '#eef2f7';
        return seg(x, y, z, [3, -7, 19], [6, -7, 26]) <= 1.1 ? '#e5483f' : null;
      },
    },

    // 草莓鮮奶油蛋糕＋蠟燭
    cake: {
      size: [29, 29, 27],
      at(x, y, z) {
        const r = hypot(x, y);
        if (z < 2) return r <= 14 ? (z ? '#aebbd0' : '#8d9ab0') : null;
        if (z <= 12 && r <= 11.5) {
          if (z === 6 || z === 7) return slice(x, y, 20) % 3 ? '#fff8f0' : '#e5483f'; // 夾層的草莓
          if (z < 6) return '#f7cf7a';
          return z === 8 || z === 9 ? '#f7cf7a' : '#fff6f2';
        }
        if (z >= 10 && r <= 12.4 && z <= 12) return '#ffb8cc';
        for (let i = 0; i < 6; i++) {
          const a = i * PI / 3 + 0.3, cx = Math.cos(a) * 8.2, cy = Math.sin(a) * 8.2;
          // 草莓：下寬上尖
          if (z >= 13 && z <= 17 && hypot(x - cx, y - cy) <= (18.2 - z) * 0.6) return (x + y + z) % 4 === 0 ? '#f8a070' : '#e02f3c';
        }
        for (const [cx, color] of [[-3, '#4f9fe0'], [0, '#f59ab5'], [3, '#5fb24a']]) {
          const dx = x - cx, dy = y - (cx ? 0 : -2);
          if (abs(dx) <= 0.5 && abs(dy) <= 0.5 || dx === 0 && abs(dy) <= 1) {
            if (z >= 13 && z <= 20) return z % 2 ? '#ffffff' : color;
          }
          if (z >= 22 && z <= 26 && hypot(dx, dy) <= (z < 24 ? 1.5 : (26.5 - z) * 0.5)) return z < 24 ? '#ff8a1f' : '#ffd83a';
          if (dx === 0 && dy === 0 && z === 21) return '#6b4a31';
        }
        return null;
      },
    },

    // 蛋杯上的一顆蛋，旁邊一顆荷包蛋
    egg: {
      size: [29, 23, 27],
      at(x, y, z) {
        const X = x + 4, r = hypot(X, y);
        const cupR = z < 2 ? 6 : z < 6 ? 2.6 : 3 + (z - 6) * 1.1;
        if (z <= 11 && r <= cupR) return z === 11 || z === 1 ? '#f6f1e4' : '#3f8fd6';
        const up = (z - 17) / 9.6;
        if (abs(up) <= 1 && r <= 7.8 * sqrt(1 - up * up) * (1 - up * 0.14)) return X === -3 && y > 2 && z >= 19 && z <= 21 ? '#fff6e8' : '#f2c999';
        if (z <= 3 && hypot(x - 8, y - 5) < 3) return hypot(x - 8, y - 5, z * 1.2) < 4.2 ? '#fbb017' : null;
        return z <= 1 && (hypot(x - 8, y - 5) < 6 || hypot(x - 10, y - 1) < 4) ? '#ffffff' : null;
      },
    },

    // 一串香蕉
    banana: (() => {
      // 每根香蕉是一條彎曲線：蒂頭 → 控制點 → 尾端
      const curves = [
        [[-9, -1, 23], [-4, -7, 9], [13, -7, 15]],
        [[-9, 0, 23], [-10, 0, 2], [13, 0, 8]],
        [[-9, 1, 23], [-15, 6, -1], [9, 7, 3]],
      ].map(([a, b, c]) => Array.from({ length: 33 }, (_, i) => {
        const t = i / 32;
        return a.map((_, k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k]);
      }));
      return {
        size: [29, 21, 29],
        at(x, y, z) {
          if (seg(x, y, z, [-9, 0, 23], [-11, 0, 27]) <= 1.8) return z >= 26 ? '#6b4a31' : '#9fae3a';
          for (let n = 2; n >= 0; n--) {
            for (let i = 0; i <= 32; i++) {
              const [px, py, pz] = curves[n][i];
              const thick = Math.min(3.2, 1.4 + Math.min(i, 32 - i) * 0.3);
              if (hypot(x - px, y - py, z - pz) <= thick) return i > 30 ? '#5a3d22' : i < 4 ? '#c6c235' : ['#e6b81f', '#f9d62e', '#ffe65a'][n];
            }
          }
          return null;
        },
      };
    })(),

    // 一串紫葡萄加一片葉子
    grape: {
      size: [23, 17, 29],
      at(x, y, z) {
        // [x, y, z]：上寬下尖
        const balls = [
          [-7, 0, 19], [0, 3, 19], [7, 0, 19], [-3, -3, 20], [4, -3, 20], [-4, 4, 17], [4, 4, 17],
          [-6, 1, 14], [0, 4, 13], [6, 1, 14], [0, -3, 14], [-3, 3, 9], [3, 3, 9], [0, -1, 9], [0, 2, 4],
        ];
        for (let i = balls.length - 1; i >= 0; i--) {
          const [cx, cy, cz] = balls[i];
          if (hypot(x - cx, y - cy, z - cz) <= 4) {
            if (x - cx >= -2 && x - cx <= -1 && y - cy >= 2 && z - cz >= 1 && z - cz <= 2) return '#e0b8f5'; // 亮點
            return ['#8e44c9', '#7a33b4', '#a055d8'][i % 3];
          }
        }
        if (seg(x, y, z, [0, 0, 20], [1, 0, 27]) <= 1.3) return '#8a5736';
        const leaf = hypot((x - 6) / 5.5, (z - 25) / 3.4);
        return abs(y) <= 1 && leaf <= 1 ? (z === 25 ? '#3d8a3a' : '#62b848') : null;
      },
    },

    // 漫畫帶骨肉
    meat: {
      size: [29, 17, 23],
      at(x, y, z) {
        // 沿著骨頭的方向轉一點，讓它斜斜的
        const c = 0.92, s = 0.39;
        const u = x * c + (z - 10) * s, w = -x * s + (z - 10) * c;
        const bulge = hypot(u / 9, w / 8, y / 7.5);
        if (bulge <= 1) {
          if (bulge > 0.75 && (floor(u + 20) % 5 === 0) && w > 0) return '#7a3014';
          return w > 3 && u < 0 && u > -5 && y > 0 ? '#e08a48' : '#b9521f';
        }
        const knob = [[13, 0, 2.4], [13, 0, -2.4], [-13, 0, 2.4], [-13, 0, -2.4]].some(([ku, ky, kw]) => hypot(u - ku, y - ky, w - kw) <= 2.8);
        return knob || abs(u) <= 13 && hypot(y, w) <= 2.3 ? '#fbf3df' : null;
      },
    },

    // 吐司條，前面切下兩片
    bread: {
      size: [29, 23, 21],
      at(x, y, z) {
        // 吐司的切面：方形身體加上兩個圓頂
        const shape = (X, w, h) => abs(X) <= w && z <= h || hypot(abs(X) - w * 0.46, z - h) <= w * 0.58;
        const face = (X, w, h) => abs(X) > w - 1.4 || z < 1.6 || z > h + w * 0.58 - 1.8 || !shape(X, w - 1.2, h - 0.6) ? '#b56a24' : '#fde7b4';
        if (y >= -11 && y <= 0 && shape(x + 6, 8, 13)) {
          if (y === 0) return face(x + 6, 8, 13);
          return z > 13 ? '#c9822e' : (y + 20) % 4 === 0 ? '#a85f1e' : '#b9702a';
        }
        if (y >= 4 && y <= 5 && shape(x - 2, 6.6, 10.5)) return face(x - 2, 6.6, 10.5);
        if (y >= 9 && y <= 10 && shape(x - 7, 6.6, 9.5)) return face(x - 7, 6.6, 9.5);
        return null;
      },
    },

    // 兩端扭起來的包裝糖果
    candy: {
      size: [29, 15, 23],
      at(x, y, z) {
        const c = 0.93, s = 0.37;
        const u = x * c + (z - 10) * s, w = -x * s + (z - 10) * c;
        const a = abs(u);
        if (hypot(u / 8, w / 7, y / 7) <= 1) return floor((u + w * 0.8 + 40) / 3) % 2 ? '#fff3f6' : '#ee4f7c';
        if (a > 7 && a <= 14.5) {
          const half = a < 9 ? 1.8 : 1.8 + (a - 9) * 1.15; // 束口再張開
          if (abs(w) <= half && abs(y) <= (a < 9 ? 1.8 : 1)) {
            if (a < 9.2) return '#f7b21e';
            return slice(a - 7, w, 28) % 2 ? '#ffd23c' : '#f7b21e';
          }
        }
        return null;
      },
    },

    // 單獨一個大漢堡，插一支小旗
    hamburger: {
      size: [29, 29, 29],
      at(x, y, z) {
        const r = hypot(x, y);
        if (z <= 4) return r <= (z === 0 ? 11.5 : 12.8) ? (z === 4 ? '#f6cd84' : '#d88f38') : null; // 下層麵包
        if (z <= 8) return r <= 13.6 ? ((x * 3 + y * 5 + z * 7 + 500) % 9 === 0 ? '#8a4522' : '#5e2a14') : null; // 肉排
        // 起司：方形，四角往下垂
        const droop = max(0, r - 11.5) * 0.9;
        if (abs(x) <= 12 && abs(y) <= 12 && z >= 9 - droop && z <= 10 - droop * 0.6) return '#ffcb1f';
        if (z === 9 || z === 10) return r <= 11.5 ? '#ffcb1f' : null;
        if (z <= 12) return r <= 12.6 ? (r > 11 ? '#ea3b30' : '#c92b28') : null; // 番茄
        if (z <= 14) return r <= 13.2 + Math.sin(atan2(y, x) * 11) * 1.2 ? (z === 14 ? '#7ed34f' : '#4fae35') : null; // 生菜
        if (z <= 23 && hypot(r / 13.2, (z - 15) / 8.6) <= 1) {
          return z >= 18 && (x * 7 + y * 4 + z * 5 + 900) % 17 === 0 ? '#fff3d0' : z === 15 ? '#f6cd84' : '#eb9c36'; // 芝麻
        }
        if (x === 0 && y === 0 && z <= 28) return '#f2e2bd';
        return y === 0 && x > 0 && x <= 7 && z >= 25 && z <= 28 - (x > 5) ? '#e5383b' : null;
      },
    },

    // 切成三角形的三明治：一個平放看夾層，一個立著看三角形
    sandwich: {
      size: [29, 23, 29],
      at(x, y, z) {
        const bread = '#fbe6b4', crust = '#b9702a';
        // 前面平放的一半：長邊朝前，是切開的那面
        const half = 14 - (8 - y) * 0.9; // 越往後越窄
        if (y >= -5 && y <= 9 && abs(x) <= half && z <= 13) {
          const edge = abs(x) > half - 1.8; // 兩個短邊是吐司皮
          if (z <= 2 || z >= 11) return edge ? crust : z === 13 ? bread : '#f3d593';
          if (z <= 4) return y > 6 && (x + 30) % 5 < 2 ? '#b6e36a' : '#55b53a'; // 生菜
          if (z <= 6) return '#e8392f'; // 番茄
          if (z <= 7) return '#ffd021'; // 起司
          return '#f28ca0'; // 火腿
        }
        // 後面立著的一半
        if (y >= -10 && y <= -7 && z <= 28 && abs(x) <= 13.5 * (1 - z / 29)) {
          if (abs(x) > 13.5 * (1 - z / 29) - 2 || z < 2) return crust;
          return y === -7 && (x * 5 + z * 3 + 200) % 13 === 0 ? '#e9c57c' : bread;
        }
        return null;
      },
    },

    // 提籃裡裝香蕉、蘋果、橘子、葡萄、西瓜
    fruit: {
      size: [29, 25, 29],
      at(x, y, z) {
        const R = 10.5 + z * 0.36;
        const inside = hypot(x / R, y / (R * 0.8));
        if (z <= 9 && inside <= 1) {
          if (inside > 0.8 || z < 2) return z >= 8 ? '#e3a85c' : (floor((atan2(y, x) / PI + 1) * 14) + floor(z / 2)) % 2 ? '#c4833f' : '#8f5526';
        }
        // 香蕉：橫在最前面的彎條
        if (abs(x) <= 10) {
          const d = hypot(y - 7, z - 11 - x * x * 0.055);
          if (d <= 2.3) return abs(x) > 8.5 ? '#7a5a1c' : d < 1 ? '#fff07a' : '#ffd521';
        }
        // 紅蘋果
        if (hypot(x - 7, y + 1, z - 15) <= 5.6) return x === 5 && y > 1 && z >= 17 ? '#ffb0a0' : '#e02f34';
        if (x === 7 && y === -1 && z >= 20 && z <= 23) return '#6b4a31';
        if (inBall(x, y, z, 10, -1, 22.5, 2.6, 1.2, 1.3)) return '#5fb24a';
        // 橘子
        if (hypot(x + 7.5, y - 1, z - 14) <= 5.2) return (x * 3 + y * 7 + z * 5 + 400) % 11 === 0 ? '#ffb347' : '#ff8a12';
        if (hypot(x + 7.5, y - 1, z - 19.4) <= 1.4) return '#4c9a3a';
        // 紫葡萄：一顆顆小球，深淺交錯才看得出是一串
        const grapes = [[-3, 4, 17], [0, 4, 17], [3, 4, 17], [-1.5, 5, 14.5], [1.5, 5, 14.5], [0, 6, 12], [-1.5, 2, 19.5], [1.5, 2, 19.5]];
        for (let i = 0; i < grapes.length; i++) {
          const [cx, cy, cz] = grapes[i];
          if (hypot(x - cx, y - cy, z - cz) <= 1.75) return z > cz && x < cx ? '#d3a2f5' : i % 2 ? '#6a27a3' : '#9446d0';
        }
        // 後面一片西瓜
        const wedge = hypot(x, z - 13);
        if (y >= -7 && y <= -5 && z >= 13 && wedge <= 14) {
          if (wedge > 12.5) return '#2f9a3c';
          if (wedge > 11) return '#eaf7c8';
          return y === -5 && (x * 3 + z * 5 + 200) % 14 === 0 ? '#2a1a1a' : '#ff4a5a';
        }
        return z <= 8 && inside <= 0.85 ? '#8f5526' : null;
      },
    },

    // 一堆蔬菜：高麗菜、花椰菜、茄子、紅蘿蔔
    vegetable: {
      size: [29, 27, 29],
      at(x, y, z) {
        // 紅蘿蔔：尖頭在右前方，葉子往左上
        const top = [-7, 6, 8], tip = [13, 9, 1.5];
        const dx = tip[0] - top[0], dy = tip[1] - top[1], dz = tip[2] - top[2];
        const t = ((x - top[0]) * dx + (y - top[1]) * dy + (z - top[2]) * dz) / (dx * dx + dy * dy + dz * dz);
        if (t >= -0.05 && t <= 1 && seg(x, y, z, top, tip) <= 4.2 * (1 - max(0, t)) + 0.6) return floor(t * 14 + 1) % 4 === 0 ? '#d8610f' : '#ff8519';
        for (const end of [[-13, 4, 14], [-10, 8, 17], [-13, 9, 9]]) {
          if (seg(x, y, z, top, end) <= 1.5) return (x + z + 100) % 3 ? '#4cae3a' : '#8ad74e';
        }
        // 紫茄子：立在右邊
        if (seg(x, y, z, [9, 1, 4], [8, -1, 13]) <= 4 - max(0, z - 8) * 0.25) return x === 7 && y > 2 ? '#a478d8' : '#6b2f9e';
        if (hypot(x - 8, y + 1, (z - 16) * 1.6) <= 3.4 || seg(x, y, z, [8, -1, 16], [10, -1, 20]) <= 1) return '#5fa632';
        // 花椰菜：後右
        if (z <= 16 && hypot(x - 4, y + 8) <= 2.6) return '#b4d977';
        for (const [cx, cy, cz] of [[4, -8, 23], [-0.5, -8, 19.5], [8.5, -8, 19.5], [4, -4, 19], [4, -11, 20]]) {
          if (hypot(x - cx, y - cy, z - cz) <= 4.3) return (x * 3 + y * 5 + z * 7 + 300) % 5 === 0 ? '#4f9a3c' : '#2f7a34';
        }
        // 高麗菜：後左，一層層的葉子
        const c = hypot(x + 7, y + 3, z - 8);
        if (c <= 8) {
          const vein = abs((x + 7) - Math.round(Math.sin(z * 0.6) * 2)) < 0.8 || abs(abs(x + 7) - (z - 3) * 0.6) < 0.8;
          return vein ? '#e8fac4' : z > 12 ? '#b5e56a' : '#8fcf52';
        }
        return null;
      },
    },

    // 母雞：紅雞冠、橘嘴、黃腳，頭朝 -x
    chicken: {
      size: [29, 19, 29],
      at(x, y, z) {
        const white = '#f7f2e6', shade = '#d9cdb4', red = '#e5343a', leg = '#f7a81f';
        const ay = abs(y);
        // 雞冠（三個圓凸）和肉垂
        if (ay <= 1 && [[-10, 25.5, 1.8], [-7.5, 27, 2], [-5, 25.5, 1.8]].some(([cx, cz, s]) => hypot(x - cx, z - cz) <= s)) return red;
        if (ay <= 2 && inBall(x, y, z, -10.5, 0, 16.5, 1.6, 2, 2.6)) return red;
        // 嘴
        if (x <= -11 && x >= -14 && ay <= (x + 14) * 0.6 && abs(z - 20) <= (x + 14) * 0.6) return z < 20 ? '#e8860f' : '#ffb82a';
        // 頭和脖子
        if (inBall(x, y, z, -7, 0, 20.5, 5, 4.6, 5)) {
          if (ay >= 3.5 && hypot(x + 8.5, z - 21.5) < 1.5) return x === -9 && z === 22 ? '#ffffff' : '#22242e';
          return white;
        }
        if (seg(x, y, z, [-6.5, 0, 17], [-2, 0, 12]) <= 4.6) return white;
        // 翅膀
        if (ay >= 6 && hypot((x - 3) / 6.5, (z - 12.5 - (x - 3) * 0.2) / 4) <= 1 && ay <= 8) {
          return abs((z - 12.5) % 3) < 1 && x > 3 ? '#c3b294' : shade;
        }
        if (inBall(x, y, z, 2, 0, 11.5, 9.5, 7.4, 6.8)) return white;
        // 翹起來的尾羽
        if (ay <= 3) {
          if (seg(x, y * 0.6, z, [7, 0, 13], [13, 0, 23]) <= 1.8) return shade;
          if (seg(x, y * 0.6, z, [8, 0, 12], [14, 0, 18]) <= 1.8) return white;
          if (seg(x, y * 0.6, z, [5, 0, 14], [9, 0, 24]) <= 1.8) return white;
        }
        // 腳和爪
        const side = abs(ay - 3);
        if (side <= 0.5 && abs(x - 1) <= 0.5 && z <= 6) return leg;
        if (z <= 1 && x >= -3 && x <= 2 && (side <= 0.5 || x <= -2 && side <= 2 && z === 0)) return leg;
        return null;
      },
    },

    // 生日：插蠟燭的兩層蛋糕，旁邊一頂派對帽和一個禮物
    birthday: {
      size: [29, 27, 29],
      at(x, y, z) {
        const r = hypot(x, y + 4);
        // 兩層蛋糕（藍色和粉紅色，和草莓蛋糕分開）
        if (z <= 8 && r <= 10.5) {
          if (z === 8 || r > 9.5 && z === 7 && slice(x, y + 4, 24) % 3 === 0) return '#fff6ea';
          return z === 3 || z === 4 ? '#ffd23f' : '#3f9ae6';
        }
        if (z > 8 && z <= 15 && r <= 7.6) {
          if (z === 15 || r > 6.6 && z === 14 && slice(x, y + 4, 18) % 3 === 0) return '#fff6ea';
          return z === 11 || z === 12 ? '#fff6ea' : '#f0609a';
        }
        // 三根分開的蠟燭和火苗
        for (const [cx, color] of [[-5, '#2fa84a'], [0, '#3f74e0'], [5, '#8e44c9']]) {
          const dx = x - cx, dy = y + 4;
          if (abs(dx) <= 0.5 && abs(dy) <= 0.5 && z >= 16 && z <= 22) return z % 3 ? color : '#ffffff';
          if (z === 23 && dx === 0 && dy === 0) return '#5a3d22';
          if (z >= 24 && z <= 28 && hypot(dx, dy) <= [1, 1.6, 1.3, 0.8, 0.4][z - 24]) return z < 26 ? '#ff8a1f' : '#ffd83a';
        }
        // 派對帽（右前）
        const h = hypot(x - 8, y - 7);
        if (z <= 13 && h <= 5.2 * (1 - z / 15)) return floor(z / 3) % 2 ? '#ffd23f' : '#e5383b';
        if (hypot(x - 8, y - 7, z - 14.5) <= 2) return '#ffffff';
        // 小禮物（左前）
        const gx = x + 8, gy = y - 7;
        if (abs(gx) <= 4 && abs(gy) <= 4 && z <= 7) return abs(gx) < 1 || abs(gy) < 1 ? '#ffd23f' : '#3fbf6a';
        if (z >= 8 && z <= 10 && abs(gy) <= 0.5 && hypot(abs(gx) - 2, z - 8.6) <= 1.8) return '#ffd23f';
        return null;
      },
    },

    // 餵：一隻手拿著碗撒飼料，下面兩隻小雞張嘴吃
    feed: {
      size: [29, 19, 29],
      at(x, y, z) {
        const skin = '#f4c29b', grain = '#f2c14e';
        // 手指從碗的前面包住，拇指扣住碗口，袖子往右
        for (const [a, b] of [[[9, 4, 20], [0, 6, 19]], [[10, 4, 17], [1, 6, 16]]]) {
          if (seg(x, y, z, a, b) <= 1.35) return b[2] > 17 ? skin : '#e9b088';
        }
        if (seg(x, y, z, [8, 4, 23], [3, 5, 25]) <= 1.4) return skin;
        if (inBall(x, y, z, 9, 1, 20, 3.6, 5, 4.6)) return skin;
        if (seg(x, y, z, [10, 0, 19.5], [14, 0, 18]) <= 3.6) return x <= 11 ? '#ffffff' : '#e5483f';
        // 傾斜的飼料碗（開口朝左下）
        const c = 0.8, s = 0.6;
        const u = x * c + (z - 22) * s, w = -x * s + (z - 22) * c;
        const R = 3.2 + (w + 3) * 0.85;
        if (w >= -3 && w <= 2 && hypot(u, y) <= R) {
          if (w > 0.5 && hypot(u, y) < R - 1.3) return (x + y * 3 + z * 5 + 300) % 3 ? grain : '#c98a2a';
          return w >= 1 ? '#ffffff' : '#3f8fd6';
        }
        // 撒下來的飼料
        for (const [gx, gy, gz] of [[-4, 3, 18], [-5, 4, 16], [-3, 4, 14], [-4, 3, 12], [-2, 5, 11], [-3, 4, 9], [-1, 4, 7], [-2, 5, 5], [0, 4, 3]]) {
          if (abs(x - gx) <= 1 && abs(y - gy) <= 0.5 && abs(z - gz) <= 0.5) return grain;
        }
        // 兩隻小黃雞
        const chick = (X, Y, dir) => { // dir：臉朝的方向（往中間）
          const U = X * dir;
          if (abs(Y) <= 3.2 && hypot(U - 3, z - 9, Y) <= 3.6) {
            if (abs(Y) >= 2 && hypot(U - 4.5, z - 10) < 1.2) return '#22242e';
            return '#ffd92e';
          }
          if (U > 6 && U <= 8.5 && abs(Y) <= 1 && abs(z - 9 + (U - 6) * 0.3) <= (8.8 - U) * 0.6) return '#f7801e';
          if (hypot(U / 4.6, Y / 4, (z - 4.6) / 3.6) <= 1) return abs(Y) > 3 && U < 2 ? '#f0b81c' : '#ffd92e';
          return z <= 1 && abs(abs(Y) - 2) < 1 && U >= -1 && U <= 2 ? '#f7801e' : null;
        };
        return chick(x + 10, y - 2, 1) || chick(x - 9, y - 4, -1)
          || (z === 0 && hypot(x + 1, y - 4) <= 3 && (x * 3 + y * 5 + 90) % 4 === 0 ? grain : null);
      },
    },
  });
}
