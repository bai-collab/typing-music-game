// 單字的 2.5D 圖。這個檔案是共用的形狀和第一批 12 個，其他分組放在 sprites 資料夾。
// 每個單字給：
//   size：寬、深、高各幾格（寬和深不要超過 30，高不要超過 30）
//   at(x, y, z)：這一格是什麼顏色，沒有東西就回傳 null
//     x 往右、y 往觀看的人（正面），中心都是 0；z 往上，最底層是 0
//   start（可不寫）：一開始從哪個角度看，預設 -0.5；擺動的預設 0（正面）
//   swing: true（可不寫）：背面沒東西看的，只左右擺動、不轉到背面
// 名稱要和 words.js 的英文完全一樣。

const { abs, atan2, floor, hypot, max, sqrt, PI } = Math;

// 橢圓球：中心 (cx, cy, cz)，三個方向的半徑
const inBall = (x, y, z, cx, cy, cz, rx, ry = rx, rz = rx) => hypot((x - cx) / rx, (y - cy) / ry, (z - cz) / rz) <= 1;
// 繞一圈切成幾等分，回傳在第幾份
const slice = (x, y, count) => floor((atan2(y, x) / PI + 1) / 2 * count) % count;

const SPRITES = {
  apple: {
    size: [23, 23, 25],
    at(x, y, z) {
      const r = hypot(x, y);
      if (inBall(x, y, z, 5, 0, 21, 4.5, 2.4, 1.6)) return '#5fb24a';
      if (r < 1.3 && z >= 14 && z < 24) return '#6b4a31';
      const up = (z - 9.5) / 10;
      if (abs(up) > 1) return null;
      const wide = 11 * sqrt(1 - up * up) * (z < 9 ? 0.86 + z * 0.0155 : 1);
      if (r > wide || r < (z - 15) * 0.9) return null;
      return '#dc3d38';
    },
  },

  ball: {
    size: [23, 23, 23],
    at(x, y, z) {
      if (hypot(x, y, z - 11) > 11.3) return null;
      if (hypot(x, y) < 3.2) return '#f6f1e4';
      return ['#e5483f', '#f6f1e4', '#3f8fd6', '#f6f1e4', '#f4c93c', '#f6f1e4'][slice(x, y, 6)];
    },
  },

  book: {
    size: [19, 9, 24],
    at(x, y, z) {
      const cover = abs(y) > 3 || x < -8;
      if (!cover) return x > 8 || z < 1 || z > 22 ? null : z % 2 ? '#f7f0dc' : '#dcd2b6';
      if (y > 3 && abs(x - 0.5) < 6 && z >= 14 && z <= 19) return z === 16 && abs(x - 0.5) < 4 ? '#7a5a2a' : '#f3cf6b';
      if (y > 3 && abs(x - 0.5) < 4 && z >= 5 && z <= 6) return '#f3cf6b';
      return x < -8 || x === -6 ? '#27589c' : '#3778c8';
    },
  },

  key: {
    size: [17, 5, 28],
    at(x, y, z) {
      if (abs(y) > 1) return null;
      const ring = hypot(x, z - 20);
      const gold = z % 5 === 0 ? '#e0a92e' : '#f5c747';
      if (ring <= 7.6) return ring > 3.6 ? gold : null;
      if (z < 14 && abs(x) <= 1.5) return gold;
      if (x > 1 && x <= 6 && (z >= 1 && z <= 3 || z >= 6 && z <= 8 && x <= 5)) return gold;
      return null;
    },
  },

  umbrella: {
    size: [29, 29, 29],
    at(x, y, z) {
      const r = hypot(x, y);
      const part = (atan2(y, x) / PI + 1) / 2 * 8;
      const scallop = abs(part % 1 - 0.5) * 2; // 傘骨的地方垂得比較低
      const top = 26 - (r / 14.4) ** 2 * 11;
      if (r <= 14.4 && z <= top && z > top - 2.2 && (r < 12.6 || scallop > (r - 12.6) / 2.4)) {
        return floor(part) % 2 ? '#f6f1e4' : '#e5483f';
      }
      if (r < 1 && z >= 3) return z > 26 ? '#8a5736' : '#c9ced8';
      const hook = hypot(x - 2.5, z - 3);
      return abs(y) < 1 && z <= 3 && hook > 1.6 && hook < 3.4 ? '#8a5736' : null;
    },
  },

  'ice-cream': {
    size: [19, 19, 30],
    at(x, y, z) {
      const r = hypot(x, y);
      if (inBall(x, y, z, 0, 0, 27, 2.2)) return '#e5483f';
      if (inBall(x, y, z, 0, 0, 21.5, 6)) return '#fff3d6';
      if (z >= 11 && inBall(x, y, z, 0, 0, 15, 8, 8, 6)) return '#f59ab5';
      if (z > 13 || r > 1 + z * 0.47) return null;
      const turn = slice(x, y, 16);
      return (turn + z) % 4 === 0 || (turn - z + 32) % 4 === 0 ? '#b97a3c' : '#e3a95c';
    },
  },

  tree: {
    size: [27, 27, 30],
    at(x, y, z) {
      const r = hypot(x, y);
      if (z < 14 && r < 2.3 + max(0, 3 - z) * 0.7) return (x + z) % 3 ? '#7a5236' : '#66432c';
      const leaf = inBall(x, y, z, 0, 0, 21, 9.5, 9.5, 8.5) || inBall(x, y, z, -6, 2, 16, 6.5)
        || inBall(x, y, z, 6.5, 1, 16.5, 6.5) || inBall(x, y, z, 0, -6, 16, 6.5) || inBall(x, y, z, 1, 6, 15.5, 6);
      if (!leaf) return null;
      return ['#3b8049', '#4c9850', '#5fae57'][abs(floor(x / 2) * 7 + floor(y / 2) * 5 + floor(z / 2) * 3) % 3];
    },
  },

  bus: {
    size: [30, 13, 18],
    at(x, y, z) {
      const wheel = hypot(abs(x) - 8.5, z - 3);
      if (abs(y) >= 4 && wheel <= 3.3) return wheel < 1.3 ? '#c9ced8' : '#2b2e3a';
      if (z < 2 || abs(y) >= 4 && wheel <= 4) return null;
      if (abs(x) > 13.6 && (z > 16 || abs(y) > 5) || z > 16 && abs(y) > 5) return null;
      if (z === 6) return '#2f3442';
      if (x > 14 && z >= 3 && z <= 4 && abs(y) >= 3) return '#fff6c4'; // 車頭燈
      if (x < -14 && z >= 3 && z <= 4 && abs(y) >= 3) return '#e5483f';
      if (z >= 9 && z <= 13) {
        if (abs(x) > 14 && abs(y) <= 4) return '#8fd3ea';
        if (abs(y) > 5 && abs(x) < 13 && floor(x + 15) % 5 !== 0) return '#8fd3ea';
      }
      return z > 16 ? '#f8dc7a' : '#f3b932';
    },
  },

  cat: {
    size: [19, 21, 25],
    at(x, y, z) {
      const fur = (z + floor(abs(x) / 4)) % 5 === 0 ? '#c9722c' : '#ee9a45';
      // 臉朝正面
      if (inBall(x, y, z, 0, 3, 14.5, 7, 6, 5.6)) {
        const front = !inBall(x, y + 1.2, z, 0, 3, 14.5, 7, 6, 5.6);
        if (front && y > 3) {
          if (abs(abs(x) - 3) < 0.6 && z >= 14 && z <= 16) return '#25303a';
          if (abs(x) < 1 && z === 13) return '#e86f7d';
          if (abs(x) < 3 && z >= 10 && z <= 12) return '#fff3e0';
        }
        return z > 16 && abs(x) < 1 || z > 16 && abs(x) === 3 ? '#c9722c' : '#ee9a45';
      }
      const ear = abs(abs(x) - 4.5);
      if (z >= 18 && z <= 23 && abs(y - 3) <= 1.5 && ear <= (24 - z) * 0.5) return y > 3 && ear < 1 && z < 22 ? '#f7b7a8' : '#ee9a45';
      if (abs(abs(x) - 3) <= 1.5 && y >= 3 && y <= 7 && z <= 8) return z < 2 ? '#fff3e0' : '#ee9a45';
      if (inBall(x, y, z, 0, -1, 5.5, 6.5, 7.5, 7.5)) return y > 3 && abs(x) < 3 ? '#fff3e0' : fur;
      // 尾巴從後面往右邊繞
      const tail = hypot(x - 1, y);
      if (z <= 2 && tail > 6.5 && tail < 9.2 && x > -1 && y < 5) return y > 2 ? '#fff3e0' : fur;
      return null;
    },
  },

  fish: {
    size: [27, 11, 19],
    at(x, y, z) {
      const Z = z - 9;
      const body = inBall(x, y, z, 3, 0, 9, 9.5, 4.4, 6.6);
      if (body) {
        if (hypot(x - 8, Z - 1.5) < 1.9 && abs(y) > 1.5) return hypot(x - 8.5, Z - 1.5) < 1.1 ? '#22303a' : '#ffffff';
        if (x > 11 && Z === -1) return '#b84a1e';
        return abs(x - 4) < 1.5 || abs(x + 2) < 1.5 ? '#fff3e0' : '#f47b35';
      }
      if (x < -4 && abs(y) <= 1 && abs(Z) <= (-x - 4) * 0.95 && abs(Z) > (-x - 10.5) * 1.4) return x < -11 ? '#f9b04d' : '#f47b35'; // 尾鰭
      if (abs(y) <= 1 && x > -3 && x < 6 && Z > 5 && Z < 9 - abs(x) * 0.3) return '#f9b04d';
      if (abs(y) <= 1 && x > -1 && x < 4 && Z < -5 && Z >= -9) return '#f9b04d';
      return null;
    },
  },

  chair: {
    size: [17, 17, 27],
    at(x, y, z) {
      const wood = '#b9793f', dark = '#9a6030';
      const leg = abs(abs(x) - 6.5) <= 1.5 && abs(abs(y) - 6.5) <= 1.5;
      if (z < 10) return leg ? dark : null;
      if (z < 12) return x % 4 === 0 ? dark : wood;
      if (y > -5) return null;
      if (abs(abs(x) - 6.5) <= 1.5) return dark;
      if (z >= 22 || z >= 15 && z <= 17) return wood;
      return abs(x) % 4 < 1 ? wood : null;
    },
  },

  pencil: {
    size: [11, 11, 30],
    at(x, y, z) {
      const r = max(abs(x), abs(x) * 0.5 + abs(y) * 0.87); // 六角形
      if (z < 4) return hypot(x, y) <= 4 ? '#f08fa0' : null;
      if (z < 7) return hypot(x, y) <= 4.6 ? (z === 5 ? '#8d95a5' : '#c9ced8') : null;
      if (z < 21) return r <= 4.4 ? (abs(x) < 1.6 || r < 3 ? '#f8d04b' : '#e8b52f') : null;
      if (hypot(x, y) > (30 - z) * 0.5) return null;
      return z >= 27 ? '#2b2e3a' : '#ecc79a';
    },
  },
};
