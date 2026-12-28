// 人物：共用一個 Q 版小人，再靠帽子、髮型和道具分辨。
{
  const SKIN = '#f6c7a0', EYE = '#2b2e3a', LIP = '#c8484a', BLUSH = '#f39a90', GOLD = '#f7c531';

  // cx/cy 站的位置；r 頭的半徑、leg 腿高、body 身高、tw 身體半寬
  const person = (x, y, z, p) => {
    const {
      cx = 0, cy = 0, r = 6, leg = 7, body = 8, tw = 3.5, skin = SKIN, hair = '#7a4a28', style = 'short',
      top = '#3f8fd6', pants = '#3a4a7a', shoes = '#8a5736', sleeve = top, skirt = null, shorts = false,
      arms = true, beard = null, stache = null, glasses = null, eye = EYE, lip = LIP, blush = BLUSH,
    } = p;
    const X = x - cx, Y = y - cy, ax = abs(X);
    const neck = leg + body, hz = neck + r - 1, Z = z - hz;
    const head = (dy = 0, grow = 0) => inBall(X, Y + dy, z, 0, 0, hz, r + 0.3 + grow, r * 0.95 + grow, r + grow);
    const face = Y > 0 && Z < r * 0.45 && ax < r - 0.6;

    if (beard && Z < -r * 0.4 && inBall(X, Y, z, 0, r * 0.55, hz - r * 0.82, r * 0.72, r * 0.6, r * 0.55)) {
      return Z >= -r * 0.4 - 1 && ax < 1.2 && Y > r * 0.6 ? lip : beard;
    }
    if (face && head() && !head(1.2)) { // 只畫在臉的表面
      const ex = r * 0.42;
      const wide = r >= 5.5 || style === 'crop'; // 兩格寬的眼睛
      if (abs(ax - (wide ? 2.5 : ex)) <= (wide ? 0.6 : 0.5) && Z >= -0.6 && Z < 1.4) return eye;
      if (glasses) {
        const d = max(abs(ax - ex), abs(Z - 0.4));
        if (d <= 1.9 && d > 0.9 || ax < 1 && Z >= 0 && Z < 1) return glasses;
      }
      if (stache && Z < -r * 0.22 && Z >= -r * 0.45 && ax < r * 0.5) return stache;
      if (Z < -r * 0.38 && Z >= -r * 0.38 - 1 && ax < r * 0.22 + 0.2) return lip;
      if (Z < -0.6 && Z >= -2.4 && abs(ax - r * 0.68) < 0.8) return blush;
      return skin;
    }

    // 頭髮
    if (style === 'crop') { // 男生短髮：只蓋頭頂和後腦上半，露出耳朵和前額
      const ear = floor(r + 0.3) + 1;
      if (ax === ear && Y >= -1 && Y <= 0 && Z >= -1.5 && Z <= 1.5) return skin;
      const crownTop = Z >= r * 0.62 + X * 0.16; // 斜瀏海
      const side = Y < r * 0.3 && Z >= r * 0.4;
      const nape = Y < -r * 0.3 && Z >= -r * 0.15;
      if ((crownTop || side || nape) && head(0, 0.8)) return hair;
    } else if (style !== 'none') {
      const back = !face && (Y < r * 0.4 || Z > r * 0.45);
      if (style === 'bald') {
        if (back && Y < 0.5 && Z > -r * 0.45 && Z < r * 0.25 && head(0, 1.1)) return hair;
      } else {
        if (back && Z > -r * 0.35 && head(0, 1.1)) return hair;
        // 瀏海
        if (Y > 0 && Z >= r * 0.45 && Z < r * 0.65 && head(0, 0.9) && (X + 20) % 4 > 1) return hair;
      }
      if (style === 'long') {
        if (Y <= -1 && Y >= -r - 0.5 && Z <= 0 && z >= neck - 5 && ax <= r + 0.8 - (z < neck - 3 ? 1 : 0)) return hair;
        if (ax >= r - 0.8 && ax <= r + 1 && Y >= -2 && Y <= 2 && Z <= 1 && z >= neck - 2) return hair;
      }
      if (style === 'pigtails') {
        if (inBall(ax, Y, z, r + 0.8, -0.5, hz + 1, 1.5)) return '#e5483f';
        if (inBall(ax, Y, z, r + 2.2, -0.5, hz - 2.5, 2.4, 2.4, 3.8)) return hair;
      }
    }
    if (head()) return skin;

    // 手
    if (arms && z >= leg && z < neck - 1) {
      const out = tw + 1.6 + (neck - 2 - z) * 0.18;
      if (abs(ax - out) <= 1 && abs(Y) <= 1.2) return z < leg + 2 ? skin : sleeve;
    }
    // 裙子蓋在身體和腿外面
    if (skirt && z >= leg - 3 && z < leg + 2) {
      const wide = tw + (leg + 2 - z) * 0.65;
      if (hypot(X / (wide + 0.4), Y / (wide * 0.75 + 0.6)) <= 1) return skirt;
    }
    if (z >= leg && z < neck) return hypot(X / (tw + 0.5), Y / 3) <= 1.15 ? top : null;
    if (z >= 2 && z < leg) {
      if (abs(ax - 2) > 1.1 || abs(Y) > 1.5) return null;
      return skirt || shorts && z < leg - 2 ? skin : pants;
    }
    return z >= 0 && z < 2 && abs(ax - 2) <= 1.4 && Y >= -1.5 && Y <= 3 ? shoes : null;
  };

  // 兩點之間的圓棒：手臂、腿、繩子、柄
  const rod = (x, y, z, [ax, ay, az], [bx, by, bz], r) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) <= r;
  };
  // 擺姿勢的手臂（person 要加 arms: false）：靠手的那一端是皮膚色
  const arm = (x, y, z, from, to, sleeve, r = 1.3) => (rod(x, y, z, from, to, r) ? (hypot(x - to[0], y - to[1], z - to[2]) <= 2 ? SKIN : sleeve) : null);
  // 側身的小人：dir 1 面向右、-1 面向左；lean 讓上半身往前傾（負的是往後仰）。手要自己畫
  const sideways = (x, y, z, { cx = 0, dir = 1, lean = 0, ...p }) => {
    const { r = 4.8, leg = 6, body = 7 } = p;
    const front = (x - cx) * dir - lean * max(0, z - leg), hz = leg + body + r - 1;
    const head = dy => inBall(front, y + dy, z, 0, 0, hz, r * 0.95, r + 0.3, r);
    if (y > 0 && abs(front - r * 0.45) <= 0.8 && z - hz >= -0.6 && z - hz < 1.4 && head(0) && !head(1.2)) return EYE;
    // person 的左右、前後對調，就變成側面
    return person(y * dir, front, z, { ...p, r, leg, body, eye: p.skin ?? SKIN, arms: false });
  };
  // 紙箱：寬 x0～x1、高到 top
  const carton = (x, y, z, x0, x1, top) => {
    if (x < x0 || x > x1 || abs(y) > 4.5 || z < 0 || z > top) return null;
    if (abs(x - (x0 + x1) / 2) <= 1 && (z > top - 4 || y > 3.5 && z > top - 5)) return '#f3d9a0'; // 膠帶
    return z === top || z === 0 || x - x0 < 1 || x1 - x < 1 ? '#8a5a2c' : '#c98a45';
  };

  // 王冠：一圈金環加上幾個尖角，前面鑲寶石
  const crown = (X, Y, z, base, rad, tall) => {
    const d = hypot(X, Y), up = z - base;
    if (up < 0 || up > tall + 2 || d > rad + 0.4 || d < rad - 1.6) return null;
    if (up > 2) {
      const part = (atan2(Y, X) / PI + 1) / 2 * 8;
      if (up - 2 > tall * (1 - abs(part % 1 - 0.5) * 1.7)) return null;
      return up > tall ? '#fff0a0' : GOLD;
    }
    if (up === 1 && Y > 0 && abs(abs(X) % 4) < 1) return abs(X) < 1 ? '#e5383f' : '#3f8fd6';
    return GOLD;
  };
  // 淡掉的兄弟姊妹用的顏色
  const FADED = { skin: '#e3cabb', hair: '#a8917c', eye: '#5d5560', lip: '#bf8f8c', blush: '#e3b9b0', shoes: '#9a8f8a' };

  Object.assign(SPRITES, {
    boy: {
      size: [21, 17, 29],
      at(x, y, z) {
        // 翹起來的一撮頭髮
        if (z >= 26 && z <= 28 && abs(x - (z - 26)) <= 1 && abs(y - 1) <= 1) return '#7a4a28';
        return person(x, y, z, {
          style: 'crop', top: z === 11 || z === 12 ? '#f6f1e4' : '#2f7fe0', sleeve: '#2f7fe0', pants: '#8a6a3f', shorts: true, shoes: '#e5483f',
        });
      },
    },

    girl: {
      size: [23, 17, 29],
      at(x, y, z) {
        return person(x, y, z, { style: 'pigtails', hair: '#5a3426', top: '#ff7fb0', skirt: '#f2559a', shoes: '#e5483f' });
      },
    },

    'dad (father)': {
      size: [21, 15, 30],
      at(x, y, z) {
        // 領帶和襯衫領子
        if (y >= 3 && y <= 4 && z >= 10 && z <= 18) {
          if (abs(x) <= (z === 18 || z === 10 ? 0 : z >= 12 && z <= 15 ? 1.5 : 1)) return '#d93434';
          if (z >= 17 && abs(x) <= 3) return '#ffffff';
        }
        return person(x, y, z, {
          r: 5.5, leg: 10, body: 9, tw: 4, style: 'crop', hair: '#4f4248', stache: '#4f4248', beard: '#4a3a34',
          top: '#8fc3ea', pants: '#a8946c', shoes: '#6b4a31',
        });
      },
    },

    baby: {
      size: [21, 23, 28],
      at(x, y, z) {
        const hz = 16, head = (dy = 0) => inBall(x, y + dy, z, 0, -1, hz, 8.6, 8, 8.2);
        // 奶嘴
        if (y >= 7 && y <= 8 && z >= 10 && z <= 14 && abs(x) <= 3.5 && hypot(x / 3.5, (z - 12) / 2.4) <= 1) return '#35b6e8';
        if (y >= 9 && y <= 10) {
          const ring = hypot(x, z - 11);
          if (ring <= 2.6 && ring > 1) return '#ffd23f';
        }
        // 頭頂一撮捲毛
        const curl = hypot(x - 1.5, z - 26);
        if (abs(y) <= 1 && curl <= 2.4 && curl > 0.6 && !(x > 1.5 && z < 26) || abs(y) <= 1 && abs(x) <= 0.5 && z >= 23 && z <= 26) return '#8a5230';
        if (head()) {
          if (y > 0 && !head(1.2)) {
            if (abs(abs(x) - 3.5) <= 0.6 && z >= 16 && z <= 18) return EYE;
            if (abs(abs(x) - 5.5) <= 1 && z >= 13 && z <= 14) return BLUSH;
          }
          return SKIN;
        }
        // 往前伸的腳
        if (inBall(abs(x), y, z, 6, 7.5, 1.6, 2.4, 2.4, 2.2)) return SKIN;
        if (inBall(abs(x), y, z, 4.5, 3, 2, 2.6, 5, 2.4)) return SKIN;
        if (inBall(x, y, z, 0, -1, 3, 5.8, 5, 4)) return z === 4 ? '#bfe4f5' : '#ffffff'; // 尿布
        if (inBall(x, y, z, 0, -1, 7, 4.8, 4, 4)) return SKIN;
        return inBall(abs(x), y, z, 6, 1, 6.5, 2.2, 2.2, 3.2) ? SKIN : null;
      },
    },

    brother: {
      size: [29, 15, 29],
      at(x, y, z) {
        return person(x, y, z, { cx: -6, r: 6, leg: 7, body: 8, style: 'crop', hair: '#5a3426', top: '#f0452f', pants: '#2f5fd0', shorts: true, shoes: '#f7c531' })
          || person(x, y, z, { ...FADED, style: 'crop', cx: 8, r: 4.5, leg: 3, body: 5, tw: 2.5, top: '#a9cbc4', pants: '#96a3bd', shorts: true });
      },
    },

    sister: {
      size: [29, 15, 29],
      at(x, y, z) {
        return person(x, y, z, { cx: -6, cy: 2, r: 5.5, leg: 4, body: 6, tw: 3, style: 'pigtails', hair: '#5a3426', top: '#ffd23f', skirt: '#f0452f', shoes: '#f0452f' })
          || person(x, y, z, { ...FADED, cx: 8, cy: -1, r: 5.5, leg: 9, body: 8, tw: 3, style: 'long', top: '#d9c4d2', skirt: '#b3a0c0' });
      },
    },

    grandpa: {
      size: [23, 17, 29],
      at(x, y, z) {
        // 柺杖
        if (y >= 2 && y <= 3) {
          if (x >= 8 && x <= 9 && z <= 13) return '#c98a45';
          const hook = hypot(x - 6.5, z - 13);
          if (z >= 13 && hook >= 1.3 && hook <= 3.3) return '#c98a45';
        }
        if (y > 2 && z >= 22 && z <= 23 && abs(abs(x) - 3) <= 1.5 && inBall(x, y, z, 0, 0, 20, 6.9, 6.4, 6.6)) return '#ffffff'; // 白眉毛
        return person(x, y, z, {
          style: 'bald', hair: '#f1f1f4', lip: '#d98d84', beard: '#f1f1f4', stache: '#f1f1f4', pants: '#6c6f7d', shoes: '#6b4a31',
          top: y > 1 && abs(x) <= 1.5 ? '#f6f1e4' : '#a8743f', sleeve: '#a8743f',
        });
      },
    },

    grandma: {
      size: [21, 17, 30],
      at(x, y, z) {
        const gray = '#b4b8c6';
        if (inBall(x, y, z, 0, -3, 27, 3.4, 3.4, 2.8)) return z === 26 ? '#8a5736' : '#d6d9e2'; // 髮髻
        // 披肩：從肩膀垂成三角形
        if (z >= 9 && z <= 14 && abs(y) <= 4 && abs(x) <= 7.5 - (14 - z) * 0.3
          && (y < 2 || abs(x) >= (14 - z) * 0.25 && abs(x) <= (z - 8) * 1.3) && !inBall(x, y, z, 0, 0, 20, 6.3, 5.7, 6)) {
          return z === 9 || (x + z + 40) % 4 === 0 ? '#f7a35c' : '#e06a3c';
        }
        return person(x, y, z, { hair: gray, glasses: '#d9a21c', top: '#f6e7c8', sleeve: '#e06a3c', skirt: '#8e62b5', shoes: '#6b4a31' });
      },
    },

    kid: {
      size: [29, 21, 30],
      at(x, y, z) {
        // 氣球和線
        if (inBall(x, y, z, 8, 0, 22.5, 5.4, 5.4, 6.4)) return inBall(x, y, z, 6, 4, 25, 1.8) ? '#fff6c8' : '#ffd23f';
        if (z >= 15 && z <= 16 && abs(x - 8) <= (17 - z) * 0.8 && abs(y) <= 1) return '#f0a020';
        if (z >= 10 && z < 15 && abs(x - 6 - (z - 10) * 0.45) <= 0.6 && abs(y) <= 0.5) return '#e8e8f0';
        const X = x + 5, Z = z - 17.5;
        // 棒球帽
        if (Z >= 3 && inBall(X, y, z, 0, 0, 17.5, 7.3, 6.8, 7.1)) return Z >= 6.5 && hypot(X, y) < 1.5 || y > 3 && abs(X) <= 2 && Z <= 5 ? '#ffffff' : '#e5383f';
        if (Z >= 3 && Z < 4 && y > 3 && hypot(X / 5.5, (y - 4) / 6) <= 1) return '#c92a34';
        return person(x, y, z, { cx: -5, r: 5.5, leg: 6, body: 7, top: '#38b06a', pants: '#3a5aa8', shorts: true, shoes: '#e5483f' });
      },
    },

    'mom (mother)': {
      size: [23, 19, 30],
      at(x, y, z) {
        const blanket = '#ffe58a';
        // 懷裡的寶寶
        if (inBall(x, y, z, -3.5, 5, 13, 3.4)) {
          if (y > 7 && abs(abs(x + 3.5) - 1.2) <= 0.6 && z === 13) return EYE;
          if (y > 7 && abs(x + 3.5) <= 0.6 && z === 11) return LIP;
          return z >= 15 || y < 4 ? blanket : '#ffd9bd';
        }
        if (inBall(x, y, z, 1, 4.5, 9.5, 6.5, 3, 3.4)) return (x + z + 40) % 5 === 0 ? '#ffffff' : blanket;
        if (z >= 7 && z <= 8 && y >= 2 && y <= 8 && abs(x) <= 6 && (y >= 6 || abs(x) >= 4)) return abs(x) <= 1.5 ? '#f6c7a0' : '#2fa9a0';
        return person(x, y, z, { style: 'long', hair: '#6b3f26', top: '#35b8ae', skirt: '#2fa9a0', arms: false, shoes: '#e5483f' })
          || (z >= 9 && z <= 13 && abs(abs(x) - 5.5) <= 1 && abs(y - 1) <= 2 ? '#35b8ae' : null);
      },
    },

    student: {
      size: [21, 21, 29],
      at(x, y, z) {
        // 書包
        if (y >= -8 && y <= -3 && z >= 6 && z <= 16 && abs(x) <= 7.5 && !(z === 16 && abs(x) > 5) && !inBall(x, y, z, 0, 0, 20, 7.1, 6.6, 6.8)) {
          return z >= 12 && z <= 13 ? '#ffd23f' : '#f07a20';
        }
        if (y >= 3 && y <= 4 && z >= 12 && z <= 14 && abs(abs(x) - 3) <= 0.6) return '#f07a20';
        // 捧著一本打開的書
        if (y >= 4 && y <= 6 && z >= 6 && z <= 12 && abs(x) <= 7) {
          const lift = floor(abs(x) / 4);
          if (z - lift < 6 || z - lift > 11) return null;
          if (y === 4 || abs(x) === 7 || z - lift === 6) return '#d8343c';
          return x === 0 ? '#8d95a5' : z % 2 === 0 && abs(x) >= 2 && abs(x) <= 5 ? '#8d95a5' : '#ffffff';
        }
        return person(x, y, z, { hair: '#3c3440', top: '#f4f4f8', pants: '#34508f', shorts: true, shoes: '#2b2e3a' });
      },
    },

    teacher: { swing: true,
      size: [29, 15, 29],
      at(x, y, z) {
        // 黑板
        if (y >= -5 && y <= -3 && x >= -14 && x <= 4 && z >= 8 && z <= 26) {
          if (x <= -13 || x >= 3 || z <= 9 || z >= 25) return '#c98a45';
          const chalk = abs(hypot(x + 2, z - 21) - 2.2) < 0.55 // 圓形和三角形
            || z === 11 && abs(x + 8) <= 3 || z > 11 && z <= 16 && abs(abs(x + 8) - (16 - z) * 0.6) < 0.5;
          return chalk && y === -3 ? '#ffffff' : '#2f7d55';
        }
        if (y === -4 && z < 8 && (abs(x + 11) <= 1 || abs(x - 1) <= 1)) return '#8a5736';
        // 教鞭
        if (y >= -2 && y <= 3 && z >= 11 && z <= 22 && x >= -6 && x <= 3) {
          const t = (z - 11) / 11;
          if (abs(x - (3 - t * 9)) <= 0.9 && abs(y - (3 - t * 5)) <= 0.9) return t > 0.82 ? '#e5383f' : '#f3d9a0';
        }
        return person(x, y, z, { cx: 8, cy: 1, r: 5.5, hair: '#6b3f26', top: '#e8793a', pants: '#4a4f6a', shoes: '#2b2e3a' });
      },
    },

    friend: {
      size: [29, 15, 25],
      at(x, y, z) {
        // 中間牽在一起的手
        const rise = abs(x) * 0.55;
        if (abs(x) <= 5 && abs(y - 1) <= 1.5 && z >= 6 + rise && z <= 8.5 + rise) return abs(x) <= 1.6 ? '#f6c7a0' : x < 0 ? '#2f7fe0' : '#f2559a';
        const own = { r: 5, leg: 5, body: 6, tw: 3 };
        return person(x, y, z, { ...own, cx: -8, style: 'crop', hair: '#5a3426', top: '#2f7fe0', pants: '#8a6a3f', shorts: true, shoes: '#e5483f' })
          || person(x, y, z, { ...own, cx: 8, style: 'pigtails', hair: '#c9722c', top: '#ff7fb0', skirt: '#f2559a', shoes: '#e5483f' });
      },
    },

    doctor: {
      size: [21, 17, 29],
      at(x, y, z) {
        const tube = '#3a3f55';
        // 頭鏡
        const mirror = hypot(x, z - 26);
        if (y >= 4 && y <= 6 && mirror <= 2.7) return mirror < 1.1 ? tube : mirror > 1.9 ? '#9aa6b8' : '#ffffff';
        if (z >= 25 && z <= 26 && inBall(x, y, z, 0, 0, 20, 7.4, 6.9, 7.1) && !inBall(x, y, z, 0, 0, 20, 5.8, 5.2, 5.5)) return tube;
        // 聽診器：細線從脖子兩側垂下，在胸前合成一條，末端是銀色圓片
        if (y >= 4 && y <= 5 && z >= 6 && z <= 8 && abs(x) <= 1) return x === 0 && z === 7 ? '#f4f7fc' : x !== 0 && z !== 7 ? '#c3ccdc' : '#7f8ca6'; // 四角淡一點才像圓的
        if (y >= 3 && y <= 4 && (z >= 11 && z <= 14 && abs(x) === (z > 13 ? 3 : z - 10) || x === 0 && z >= 9 && z <= 10)) return '#2b2e3a';
        const coat = '#f7f8fc';
        return person(x, y, z, { hair: '#4a3226', top: y > 1 && abs(x) <= 2 && z >= 9 ? '#9fd4f0' : coat, sleeve: coat, skirt: coat, pants: '#4a5478', shoes: '#2b2e3a' });
      },
    },

    king: {
      size: [27, 19, 29],
      at(x, y, z) {
        const red = '#d42a35', fur = '#ffffff';
        const jewel = crown(x, y, z, 20, 5.6, 6);
        if (jewel) return jewel;
        // 權杖
        if (inBall(x, y, z, 11, 2, 21, 2.3)) return '#e5383f';
        if (abs(x - 11) <= 1 && y >= 1 && y <= 3 && z <= 19 || z >= 18 && z <= 19 && abs(x - 11) <= 2 && abs(y - 2) <= 2) return GOLD;
        // 披風
        if (z <= 13 && y <= 1 && y >= -8 && abs(x) <= 11 - z * 0.45 && !inBall(x, y, z, 0, 0, 16, 5.8, 5.2, 5.5)) {
          if (z <= 1 || z >= 12 || abs(x) > 9.6 - z * 0.45 && y > -2) return (x + z * 3 + 60) % 5 === 0 ? '#2b2e3a' : fur;
          if (y < -3 - (13 - z) * 0.4) return null;
          return red;
        }
        return person(x, y, z, {
          r: 5.5, leg: 5, body: 7, tw: 4.5, hair: '#8a5230', beard: '#8a5230', stache: '#8a5230',
          top: abs(x) <= 1 && y > 0 ? GOLD : '#7a48b8', sleeve: red, skirt: '#7a48b8', shoes: '#2b2e3a',
        });
      },
    },

    queen: {
      size: [27, 25, 30],
      at(x, y, z) {
        const gown = '#d6459a';
        const jewel = crown(x, y, z, 23, 6, 4);
        if (jewel) return jewel;
        // 大蓬裙
        const r = hypot(x, y);
        if (z <= 11 && r <= 12.2 - (z / 11) ** 2 * 8.2) {
          if (z <= 1 || z === 6) return GOLD;
          return y > 0 && abs(x) <= (11 - z) * 0.45 + 1 ? '#ffd9ee' : gown;
        }
        if (y >= 3 && y <= 4 && z >= 13 && z <= 14 && abs(x) <= 1) return z === 13 ? '#3fc0e8' : GOLD;
        if (inBall(abs(x), y, z, 4.5, 0, 13.5, 2.4)) return gown;
        return person(x, y, z, { leg: 9, body: 6, tw: 3, style: 'long', hair: '#5a3426', top: gown, sleeve: '#f6c7a0', shoes: gown });
      },
    },

    nurse: {
      size: [25, 17, 30],
      at(x, y, z) {
        const X = x + 2, pink = '#ff9fc2';
        // 護士帽和紅十字
        if (z >= 23 && z <= 29 && y >= -1 && y <= 5 && abs(X) <= 5.5 - (z >= 29 ? 1 : 0) && !inBall(X, y, z, 0, 0, 20, 6, 5.5, 5.8)) {
          if (y >= 4 && (abs(X) <= 1 && z >= 23 && z <= 28 || z >= 25 && z <= 26 && abs(X) <= 3)) return '#e02f2f';
          return '#ffffff';
        }
        // 大針筒
        if (abs(y - 1) <= 2) {
          const d = hypot(x - 9, y - 1);
          if (z >= 8 && z <= 19 && d <= 2.2) return y > 1 && z % 3 === 0 && x < 9 ? '#2b2e3a' : z <= 14 ? '#4fd0ee' : '#e4f6fc';
          if (z === 20 && abs(x - 9) <= 3 || z === 21 && d <= 1.2) return '#9aa6b8';
          if (z >= 22 && z <= 28 && abs(x - 9) <= 0.5 && abs(y - 1) <= 0.5) return '#d5dbe6';
          if (z >= 5 && z < 8 && abs(x - 9) <= 0.8 && abs(y - 1) <= 0.8) return '#9aa6b8';
          if (z >= 3 && z < 5 && abs(x - 9) <= 2.5) return '#d5dbe6';
        }
        return person(x, y, z, { cx: -2, hair: '#5a3426', top: y > 1 && abs(X) <= 2 && z <= 11 ? '#ffffff' : pink, sleeve: pink, skirt: pink, shoes: '#ffffff' });
      },
    },

    aunt: {
      size: [25, 17, 29],
      at(x, y, z) {
        const X = x + 2, hair = '#a0482c';
        // 一顆一顆的短捲髮
        const curls = [[-6.5, 0, 19], [6.5, 0, 19], [-6, 1, 23], [6, 1, 23], [-3, 3, 25.5], [1, 3.5, 26], [4, 2, 25.5], [0, -1, 26.5],
          [-4, -3, 24], [4, -3, 24], [0, -5.5, 22], [-4.5, -4, 18.5], [4.5, -4, 18.5], [0, -5, 17]];
        if (curls.some(([a, b, c]) => inBall(X, y, z, a, b, c, 2.6))) return hair;
        // 手提包
        const loop = hypot(x - 8, z - 9);
        if (y >= 1 && y <= 2 && z >= 9 && loop <= 3.4 && loop > 1.8) return '#8a4a20';
        if (abs(x - 8) <= 3.5 + (z < 7 ? 1 : 0) && abs(y - 1.5) <= 2.6 && z >= 2 && z <= 9) return z === 8 ? '#8a4a20' : y > 3 && abs(x - 8) <= 1 && z >= 6 && z <= 7 ? GOLD : '#c97a30';
        const dot = (floor((X + 20) / 2) + floor(z / 2) * 2) % 4 === 0 && z % 2 === 0;
        const dress = dot ? '#ffffff' : '#3fae5a';
        if (y >= 3 && y <= 4 && z >= 13 && z <= 14 && abs(X) <= 3 && (abs(X) >= 2 || z === 13)) return '#fff6e0'; // 珍珠項鍊
        return person(x, y, z, { cx: -2, hair, top: dress, sleeve: '#3fae5a', skirt: dress, shoes: '#c9332f' });
      },
    },

    family: {
      size: [29, 15, 27],
      at(x, y, z) {
        if (y >= 3 && y <= 4 && x >= -10 && x <= -8 && z >= 10 && z <= 15) return '#d93434';
        return person(x, y, z, { cx: -9, r: 4.6, leg: 8, body: 8, tw: 3, style: 'crop', hair: '#4f4248', top: '#8fc3ea', pants: '#a8946c', shoes: '#6b4a31' })
          || person(x, y, z, { cx: 9, r: 4.6, leg: 7, body: 7, tw: 3, style: 'long', hair: '#6b3f26', top: '#35b8ae', skirt: '#2fa9a0', shoes: '#e5483f' })
          || person(x, y, z, { cx: 0, cy: 3, r: 4, leg: 4, body: 5, tw: 2.5, hair: '#c9722c', top: '#ffd23f', pants: '#e5483f', shorts: true });
      },
    },

    lucky: { swing: true,
      size: [25, 5, 30],
      at(x, y, z) {
        const Z = z - 18, ax = abs(x), aZ = abs(Z);
        // 四片心形葉子，沿著斜角長出去
        const u = (ax + aZ) / 1.414, v = abs(ax - aZ) / 1.414;
        const lobe = hypot(u - 8.2, v - 2.8);
        if (abs(y) <= 1 && ax > 0.6 && aZ > 0.6 && (lobe <= 3.5 || u <= 8.2 && v <= u * 0.75)) {
          if (lobe > 2.4 && u > 8 || u <= 8.2 && v > u * 0.75 - 1) return '#2f8a3a';
          return y === 1 && v < 0.6 && u < 9 ? '#c4ee8a' : '#58c04a';
        }
        if (abs(y) <= 1 && ax <= 1 && aZ <= 1) return '#c4ee8a';
        // 彎彎的莖
        if (abs(y) <= 1 && z < 18 && abs(x - (18 - z) * (18 - z) / 70) <= 0.9) return '#3f9c40';
        return null;
      },
    },

    repeat: { swing: true,
      size: [29, 5, 25],
      at(x, y, z) {
        if (abs(y) > 2) return null;
        // 上下兩個箭頭，轉 180 度就是另一個：一段圓弧接一個大三角形
        const c = 0.766, s = 0.643; // 三角形接在 40 度的地方
        for (const [X, Z, color] of [[x, z - 11.5, '#35c0ee'], [-x, 11.5 - z, '#ffb02e']]) {
          const r = hypot(X, Z), a = atan2(Z, X) / PI * 180;
          if (a >= 40 && a <= 148 && abs(r - 10) <= 1.8) return color;
          const along = (X - 10 * c) * s - (Z - 10 * s) * c, across = (X - 10 * c) * c + (Z - 10 * s) * s;
          if (along >= -0.5 && along <= 8.5 && abs(across) <= 6.4 * (1 - along / 9)) return color;
        }
        return null;
      },
    },

    number: { swing: true,
      size: [27, 7, 26],
      at(x, y, z) {
        const FONT = ['010110010010111', '111001111100111', '111001111001111'];
        // 三塊積木：1 在上面，2 和 3 在下面
        for (const [i, left, base, color] of [[0, -6, 13, '#e5483f'], [1, -13, 0, '#2f7fe0'], [2, 1, 0, '#3aa648']]) {
          const dx = x - left, dz = z - base;
          if (dx < 0 || dx > 12 || dz < 0 || dz > 12) continue;
          if (y < 3 || dx < 1 || dx > 11 || dz < 1 || dz > 11) return dz === 12 || dx === 0 ? '#f7c531' : color;
          const column = floor((dx - 3) / 2), row = floor((11 - dz) / 2);
          return column >= 0 && column < 3 && row < 5 && FONT[i][row * 3 + column] === '1' ? color : '#fff6e0';
        }
        return null;
      },
    },

    great: { swing: true,
      size: [29, 7, 30],
      at(x, y, z) {
        // 右上角兩顆閃亮亮
        for (const [sx, sz, big] of [[8, 23, 5], [12, 17, 2]]) {
          const dx = abs(x - sx), dz = abs(z - sz);
          if (abs(y) <= 1 && dx + dz <= big && (dx < 1.5 - dz / big || dz < 1.5 - dx / big || dx + dz <= big / 2)) return '#ffe14d';
        }
        if (abs(y) > 3) return null;
        // 袖口
        if (x >= -14 && x <= -8 && z <= 13) return x >= -9 ? '#ffffff' : '#2f7fe0';
        // 翹起來的大拇指
        if (abs(y) <= 2 && rod(x, 0, z, [-3.5, 0, 14], [-1.5, 0, 25.5], 3.4)) return y === 2 && z >= 24 && abs(x + 1.5) <= 1.5 ? '#ffe2d0' : SKIN;
        // 四根彎起來的手指
        const row = floor(z / 4), end = [6, 8, 9, 8][row];
        if (z < 16 && x >= -2 && x <= end + 2) {
          const round = hypot(max(0, x - end), z - row * 4 - 1.5);
          if (round <= 2.3) return z % 4 === 0 && x > -1 ? '#c98a66' : SKIN;
          return x <= end ? '#c98a66' : null;
        }
        return x >= -7 && x < -2 && z >= 0 && z <= 15 ? SKIN : null;
      },
    },

    break: { swing: true,
      size: [29, 3, 28],
      at(x, y, z) {
        // 立著看的花瓶（窄底、大肚子、細脖子、外翻的瓶口），被鋸齒狀的裂縫分成兩半
        const vase = (u, w) => {
          const wide = w <= 8 ? 5 + w * 0.55 : w <= 17 ? 9.4 - (w - 8) * 0.7 : 3.1 + max(0, w - 19) * 1.1;
          if (w < 0 || w > 22 || abs(u) > wide) return null;
          if (w === 4 || w >= 21) return '#ffffff';
          return hypot(abs(u) - 4.5, w - 6.5) < 1.7 || hypot(u, w - 14) < 1.7 ? '#ffd23f' : '#3f7fe0';
        };
        const zig = 8 + abs((((x + 32) % 8) + 8) % 8 - 4) * 1.3; // 鋸齒狀的裂口
        // 下半截留在原地，上半截往右上方震開，中間空出一道鋸齒縫；裂口是白色的瓷
        if (z <= zig) {
          const color = vase(x + 3, z);
          return color ? (z > zig - 1 ? '#ffffff' : color) : rest();
        }
        if (z > zig + 4.5) {
          const color = vase(x - 1, z - 4.5);
          return color ? (z <= zig + 5.5 ? '#ffffff' : color) : rest();
        }
        return rest();
        function rest() {
          // 震開的線
          if ([[[-9, 17], [-12, 22]], [[-11, 14], [-14, 15]], [[-6, 19], [-6, 23]]].some(([a, b]) => rod(x, 0, z, [a[0], 0, a[1]], [b[0], 0, b[1]], 0.9))) return '#ffe14d';
          // 掉在地上的碎片
          for (const [px, size] of [[9, 3.5], [12.5, 2]]) if (z <= size && abs(x - px) <= size - z * 0.8 && x - px <= size - z) return '#3f7fe0';
          return null;
        }
      },
    },

    loud: { swing: true,
      size: [29, 19, 26],
      at(x, y, z) {
        const r = hypot(y, z - 15);
        // 喇叭口、喇叭身、吹嘴
        if (x >= 1 && x <= 3 && r <= 9.3) return r > 7 ? '#ffffff' : x === 1 ? '#7a1f1f' : null;
        if (x >= -8 && x < 1 && r <= 2.8 + (x + 8) * 0.65) return x === -5 ? '#ffffff' : '#e5383f';
        if (x >= -12 && x < -8 && r <= 2.8) return '#c9ced8';
        if (x >= -14 && x < -12 && r <= 3.8) return '#4a4f6a';
        // 握把
        if (abs(y) <= 1.5 && x >= -7 && x <= -4 && z < 14) return '#4a4f6a';
        if (abs(y) <= 2 && x >= -9 && x <= -2 && z <= 1) return '#4a4f6a';
        // 三道聲波
        const dx = x - 2, dz = z - 15, d = hypot(dx, dz);
        if (abs(y) <= 1 && dx > 0 && abs(dz) <= dx * 1.05 && [5.5, 9, 12.3].some(R => abs(d - R) <= 0.8)) return '#ffe14d';
        return null;
      },
    },

    uncle: {
      size: [29, 15, 30],
      at(x, y, z) {
        // 大人：頭小、身體和腿長，一手搭在只到他腰部的小孩頭上
        const jacket = '#2f8a4e', X = x + 5, hz = 23.5, mustache = '#15161c';
        const head = dy => inBall(X, y + dy, z, 0, 0, hz, 4.8, 4.3, 4.5);
        // 八字鬍：從鼻子下面往兩邊垂下來，和眼睛隔一排
        if (y > 0 && head(-0.6) && !head(1.2)) {
          const ax = abs(X), Z = z - hz;
          if (Z === -2.5 && ax <= 2 || Z === -3.5 && ax >= 2 && ax <= 3 || Z === -4.5 && ax === 3) return mustache;
        }
        // 外套中間的襯衫和深色翻領
        if (y >= 3 && y <= 4 && z >= 12 && z <= 19) {
          if (abs(X) <= 0.6) return '#f7d04a';
          if (abs(abs(X) - (z - 11) * 0.3) <= 0.6 && z >= 15) return '#1f5c36';
        }
        // 放在小孩頭上的手
        if (inBall(x, y, z, 6.5, 2, 15.5, 2.1, 2, 1.7)) return SKIN;
        return person(x, y, z, { cx: -5, r: 4.5, leg: 10, body: 10, tw: 4, style: 'crop', hair: '#2b2e3a', lip: SKIN, top: jacket, pants: '#3a4a7a', shoes: '#6b4a31', arms: false })
          || arm(x, y, z, [-0.5, 0, 18], [6.5, 2, 15.5], jacket)
          || arm(x, y, z, [-9.5, 0, 18], [-11.5, 0.5, 11], jacket)
          || person(x, y, z, { cx: 8, r: 4, leg: 3, body: 4, tw: 2.5, hair: '#c9722c', top: '#e5483f', pants: '#2f6fe0', shorts: true, shoes: '#ffd23f' });
      },
    },

    afraid: {
      size: [29, 17, 30],
      at(x, y, z) {
        // 右邊飄出一隻幽靈
        const gx = x - 8.5, gz = z - 20;
        if (gz >= 0 ? inBall(gx, y, gz, 0, -1, 0, 5.8, 4.5, 7) : z >= 10 + abs(((gx + 30) % 4) - 2) * 1.2 && hypot(gx / 5.8, (y + 1) / 4.5) <= 1) {
          if (y >= 1 && (hypot(abs(gx) - 2.3, (z - 22) / 1.4) <= 1.3 || hypot(gx, (z - 17) / 1.3) <= 1.8)) return '#3a2f55';
          return '#f4f2ff';
        }
        if (inBall(x, y, z, 2, 1, 16, 2.6, 1.5, 1.5)) return '#f4f2ff'; // 幽靈伸出的手
        const X = x + 6, hz = 16, r = 7;
        // 冷汗
        for (const [dx, dz] of [[-6, 24], [-9.5, 16]]) {
          if (y >= 3 && y <= 4 && (inBall(X, 0, z, dx, 0, dz, 1.8) || abs(X - dx) <= (dz + 4 - z) * 0.4 && z > dz && z <= dz + 4)) return '#5fd0ff';
        }
        // 雙手摀著臉頰
        if (inBall(abs(X), y, z, 5.6, 6, 12.5, 1.9, 1.9, 2.6)) return SKIN;
        const sleeve = arm(abs(X), y, z, [3.5, 1, 9], [5.5, 5, 10.5], '#8e62b5', 1.4);
        if (sleeve) return sleeve;
        // 臉：上半發青、眼睛瞪大、嘴巴張大
        const head = dy => inBall(X, y + dy, z, 0, 0, hz, r + 0.3, r * 0.95, r);
        if (y > 0 && z < hz + 3.5 && abs(X) < r - 0.6 && head(0) && !head(1.2)) {
          if (hypot(abs(X) - 2.8, z - 17) <= 2) return abs(X) === 3 && z === 17 ? EYE : '#ffffff';
          if (hypot(X / 2.6, (z - 12) / 2.6) <= 1) return z < 11 ? '#e8607f' : '#5a1f2a';
          return z >= 19 && abs(X) % 2 === 0 ? '#5a6fc4' : z >= 16 ? '#9fb4ec' : '#d9d3e8';
        }
        return person(x, y, z, { cx: -6, r, leg: 4, body: 6, hair: '#3c2a22', top: '#8e62b5', pants: '#3a4a7a', shoes: '#e5483f', arms: false, skin: '#e8d0d0' });
      },
    },

    hurt: {
      size: [27, 19, 29],
      at(x, y, z) {
        const r = 7, hz = 17, shirt = '#5a9ae0', white = '#ffffff';
        const head = (dy, grow = 0) => inBall(x, y + dy, z, 0, 0, hz, r + 0.3 + grow, r * 0.95 + grow, r + grow);
        // 痛的記號
        if (abs(y) <= 1) {
          for (const [a, b] of [[[9, 23], [11.5, 26]], [[10, 20], [13, 20.5]], [[7, 25], [7.5, 28]]]) {
            if (rod(x, 0, z, [a[0], 0, a[1]], [b[0], 0, b[1]], 0.9)) return '#ffb02e';
          }
        }
        // 包在頭上的繃帶，上面有一個腫包
        if (z >= 20 && z <= 22 && head(0, 1.4) && !head(0, -0.4)) return z === 21 && abs(x + z - 21) % 4 === 0 ? '#d5dbe6' : white;
        if (inBall(x, y, z, 3, 1, 24.5, 3)) return '#f08a80';
        // 臉：緊閉的眼睛、眼淚、垂下的嘴角、OK 繃
        if (y > 0 && z < 20 && abs(x) < r - 0.6 && head(0) && !head(1.2)) {
          const ax = abs(x);
          if (ax >= 2 && ax <= 4 && z === (ax === 3 ? 18 : 17)) return EYE;
          if (x === -3 && z >= 13 && z <= 16) return '#5fd0ff';
          if (z === 13 && ax <= 1 || z === 12 && ax === 2) return LIP;
          if (abs(x - 4) <= 2 && abs(z - 14.5) <= 0.6 || abs(x - 4) < 0.6 && abs(z - 14.5) <= 1.5) return '#e0a060';
          return SKIN;
        }
        // 三角巾吊著的手臂
        if (rod(x, y, z, [-3, 4.5, 8.5], [3.5, 4.5, 9.5], 1.8)) return x >= 3 ? SKIN : white;
        if (inBall(x, y, z, 5.3, 4.5, 10, 1.9)) return SKIN;
        if (y >= 4 && y <= 5 && z >= 6 && z < 8 && abs(x + 0.5) <= (z - 4.5) * 1.6) return white;
        if (rod(x, y, z, [-4, 4, 9], [-1, 3.5, 13], 0.8) || rod(x, y, z, [4, 4, 9], [2, 3.5, 13], 0.8)) return white;
        return person(x, y, z, { r, leg: 5, body: 7, hair: '#5a3426', top: shirt, pants: '#3a4a7a', shoes: '#e5483f', arms: false })
          || arm(x, y, z, [-4.5, 0, 10], [-4, 4, 8.5], shirt)
          || arm(x, y, z, [4.5, 0, 10], [6.5, 0, 5], shirt);
      },
    },

    work: {
      size: [29, 17, 30],
      at(x, y, z) {
        const vest = '#f57c20', X = x - 1, helmet = '#ffd23f';
        // 工地帽
        if (z === 22 && inBall(X, y, z, 0, 0.5, 22, 8.2, 7.8, 1.5)) return '#e8b020';
        if (z >= 22 && inBall(X, y, z, 0, 0, 21.5, 6.8, 6.3, 6.8)) return abs(X) < 1 ? '#fff0a0' : helmet;
        // 高高舉起的大槌子
        if (x >= 8 && x <= 14 && abs(y - 2) <= 2.5 && z >= 22 && z <= 27) return x === 9 || x === 13 ? '#5d6478' : '#9aa6b8';
        if (rod(x, y, z, [11, 2, 9], [11, 2, 22], 1)) return '#b97a3c';
        // 砌到一半的磚牆
        if (x >= -14 && x <= -6 && y >= 0 && y <= 4 && z <= 11 && !(z > 7 && x > -10)) {
          return z % 4 === 3 || (x + 20 + floor(z / 4) * 3) % 6 === 0 ? '#e8ddc8' : '#c4503a';
        }
        // 反光背心的銀條
        const body = person(x, y, z, { cx: 1, r: 5.5, leg: 7, body: 8, tw: 4, hair: '#3c2a22', top: vest, pants: '#34508f', shoes: '#5a3a24', arms: false });
        if (body === vest && (z === 9 || abs(X) === 2 && y > 0)) return '#e8f4ff';
        return body
          || arm(x, y, z, [5.5, 0, 13], [11, 2, 13], '#4a78c8', 1.5)
          || arm(x, y, z, [-3.5, 0, 13], [-7, 2, 10], '#4a78c8', 1.5);
      },
    },

    ask: { swing: true,
      size: [29, 13, 29],
      at(x, y, z) {
        const shirt = '#e5483f';
        // 頭旁邊的大問號
        if (abs(y) <= 1.5) {
          const qx = x - 7.5, qz = z - 21;
          const hook = abs(hypot(qx, qz) - 4.8) <= 1.6 && !(qx < 0 && qz < 0.5);
          if (hook || abs(qx) <= 1.5 && z >= 11 && z <= 17 || abs(qx) <= 1.5 && z >= 5 && z <= 8) return '#ffd23f';
        }
        // 右手舉高
        if (inBall(x, y, z, -0.5, 1, 26, 2, 1.8, 2.2)) return SKIN;
        return person(x, y, z, { cx: -7, r: 5.5, leg: 6, body: 7, hair: '#3c2a22', top: shirt, pants: '#3a4a7a', shoes: '#2b2e3a', arms: false })
          || arm(x, y, z, [-3.5, 0, 11], [0, 0.5, 14], shirt)
          || arm(x, y, z, [0, 0.5, 14], [-0.5, 1, 25], shirt)
          || arm(x, y, z, [-10.5, 0, 11], [-13, 1, 6], shirt);
      },
    },

    blow: { swing: true,
      size: [29, 17, 29],
      at(x, y, z) {
        const shirt = '#3fae5a', r = 6.5, hz = 17.5, cx = -8;
        // 嘴前的吹泡泡圈
        const wand = hypot(x - 0.5, z - 14.5);
        if (abs(y - 3) <= 1 && wand <= 2.4 && wand > 1) return '#ff7fb0';
        if (rod(x, y, z, [-1.5, 4.5, 9.5], [0.5, 3, 12.5], 0.7)) return '#ff7fb0';
        // 三顆大小不同的泡泡，從吹泡泡圈往外飄
        for (const [bx, bz, R] of [[4.5, 17, 1.8], [8.5, 23.5, 3], [11.5, 14.5, 2.4]]) {
          if (hypot(x - bx, y - 2, z - bz) > R) continue;
          return x - bx < 0 && z - bz > 0 && hypot(x - bx, z - bz) > R * 0.3 ? '#ffffff' : '#7fd6fa';
        }
        // 鼓起來的臉頰、嘟起來的嘴
        if (inBall(x, y, z, cx + 4, 4.5, hz - 2.5, 3, 2.8, 2.6)) return '#f7a89a';
        const lips = hypot(y - 2, z - (hz - 3));
        if (x >= cx + 6 && x <= cx + 8 && lips <= 1.6) return LIP;
        // 側面看得到的閉眼
        const side = y > 0 && inBall(x, y, z, cx, 0, hz, r * 0.95, r + 0.3, r) && !inBall(x, y + 1.2, z, cx, 0, hz, r * 0.95, r + 0.3, r);
        if (side && x >= cx + 1 && x <= cx + 4 && z >= hz && z <= hz + 1) return EYE;
        // person 的左右、前後對調，就變成面向右邊
        return person(y, x - cx, z, { r, leg: 6, body: 7, style: 'crop', hair: '#5a3426', top: shirt, pants: '#3a4a7a', shoes: '#e5483f', eye: SKIN, lip: SKIN, arms: false })
          || arm(x, y, z, [cx + 1, 4, 11], [cx + 6, 5, 9.5], shirt);
      },
    },

    dirty: {
      size: [29, 21, 27],
      at(x, y, z) {
        const mud = '#6e4522', wet = '#8c5c30';
        // 臉上、衣服上的泥巴
        const spots = [[-4, 5, 17, 2.4], [4.5, 4, 20, 2], [2, 4, 9.5, 2.6], [-3, 3, 12, 1.8], [-6, 2, 23, 2.6], [3, 0, 26, 2.6], [8, 0, 9, 2], [-8, 0, 7, 2], [-2, 3, 3, 2], [3, 3, 1, 2.4], [-5, -5, 16, 3], [3, -3, 9, 2.6]];
        const body = person(x, y, z, { r: 6.5, leg: 6, body: 7, hair: '#c9a04a', top: '#f4f4f8', pants: '#7fb0e8', shorts: true, shoes: mud });
        if (body) return body !== EYE && spots.some(([a, b, c, R]) => inBall(x, y, z, a, b, c, R)) ? mud : body;
        // 腳下的泥坑和濺起來的泥點
        if (z < 2 && hypot(x / 13, y / 9) <= 1 - z * 0.12) return (floor(x / 2) + floor(y / 2) * 3) % 4 === 0 ? wet : mud;
        for (const [a, b, c, R] of [[-10, 3, 6, 1.6], [-12, 0, 10, 1.1], [10, 4, 5, 1.8], [12, 1, 9, 1.1], [7, 6, 4, 1.2]]) {
          if (inBall(x, y, z, a, b, c, R)) return wet;
        }
        return null;
      },
    },

    dry: { swing: true,
      size: [29, 9, 30],
      at(x, y, z) {
        // 右上角的大太陽
        const sx = x - 8, sz = z - 24.5, d = hypot(sx, sz);
        if (abs(y + 2) <= 1) {
          if (d <= 3.4) return d <= 2 ? '#ffe86a' : '#ffc928';
          if (d >= 4.4 && d <= 6 && (abs(sx) < 0.8 || abs(sz) < 0.8 || abs(abs(sx) - abs(sz)) < 1)) return '#ff9d1f';
        }
        // 草地、兩根柱子、曬衣繩
        if (z <= 1) return abs(y) <= 3 ? ((x + 30) % 3 ? '#5fae57' : '#4c9850') : null;
        if (abs(abs(x) - 13) <= 0.6 && abs(y) <= 0.6 && z <= 20) return '#b97a3c';
        if (z === 19 && abs(y) <= 0.6 && abs(x) <= 13) return '#f0e6d0';
        // 夾子
        if (z >= 18 && z <= 20 && abs(y - 1) <= 0.6 && [-9, -3, 3, 9].includes(x)) return '#ffd23f';
        if (abs(y) > 1) return null;
        // 上衣
        const ax = abs(x + 6);
        if (z >= 7 && z <= 18 && ax <= (z >= 14 ? 6 : 3.6) && !(z >= 14 && z < 16 && ax > 4) && !(z === 18 && ax < 1.5)) return z === 11 || z === 10 ? '#ffffff' : '#e5483f';
        // 兩隻襪子
        for (const sock of [3, 9]) {
          const dx = x - sock;
          if (z >= 9 && z <= 18 && dx >= -1.5 && dx <= 1.5 || z >= 8 && z <= 11 && dx >= -1.5 && dx <= 3) return z >= 16 ? '#ffffff' : '#3f8fd6';
        }
        return null;
      },
    },

    wear: { swing: true,
      size: [23, 17, 30],
      at(x, y, z) {
        const coat = '#f08a30', hz = 10, ax = abs(x), Z = z - hz;
        // 正要戴到頭上的毛線帽
        if (inBall(x, y, z, 0, 0, 28, 1.9)) return '#ffd23f';
        if (z >= 23 && z <= 24 && hypot(x / 6.8, y / 6) <= 1) return ax % 3 === 1 ? '#5aa8e0' : '#9fd4f0';
        if (z > 24 && inBall(x, y, z, 0, 0, 24, 6, 5.4, 4.5)) return '#2f6fe0';
        // 兩手抓著帽子兩邊
        if (inBall(ax, y, z, 7.5, 1, 23.5, 1.9)) return SKIN;
        // 帽子和頭中間往下的箭頭
        if (y >= 4 && y <= 5 && (z >= 14 && z <= 17 && ax <= z - 13 || z >= 18 && z <= 22 && ax <= 1)) return '#ffd23f';
        // 開心的臉：彎彎的眼睛和張開笑的嘴
        const head = dy => inBall(x, y + dy, z, 0, 0, hz, 5.3, 4.75, 5);
        if (y > 0 && head(0) && !head(1.2) && ax < 4.5) {
          if (ax === 2 && Z === 1 || (ax === 1 || ax === 3) && Z === 0) return EYE;
          if (Z === -2 && ax <= 2 || Z === -3 && ax <= 1) return LIP;
        }
        return person(x, y, z, { r: 5, leg: 2, body: 4, hair: '#5a3426', top: coat, pants: '#3a4a7a', shoes: '#e5483f', eye: SKIN, lip: SKIN, arms: false })
          || arm(x, y, z, [-4, 0, 5], [-8.5, 1, 12], coat)
          || arm(x, y, z, [-8.5, 1, 12], [-7.5, 1, 22.5], coat)
          || arm(x, y, z, [4, 0, 5], [8.5, 1, 12], coat)
          || arm(x, y, z, [8.5, 1, 12], [7.5, 1, 22.5], coat);
      },
    },

    show: { swing: true,
      size: [29, 17, 28],
      at(x, y, z) {
        const ax = abs(x);
        // 台下三個看表演的觀眾（看到的是後腦勺）
        for (const [px, hair, shirt] of [[-9, '#8a5230', '#3f8fd6'], [0, '#e0a92e', '#3fae5a'], [9, '#4f4248', '#8e62b5']]) {
          if (inBall(x, y, z, px, 6, 4.5, 2.8, 2.2, 2.8)) return hair;
          if (z <= 2 && hypot((x - px) / 3.8, (y - 6) / 2) <= 1) return shirt;
        }
        if (y > 3) return null;
        // 木頭舞台
        if (z <= 5) return z === 5 ? ((x + 30) % 4 === 0 ? '#96673f' : '#d9a566') : y === 3 && z === 3 && (x + 30) % 4 === 0 ? '#ffe14d' : '#8a5736';
        const fold = floor((x + 30) / 2) % 2 ? '#c92a34' : '#e8484f';
        // 上面的布幔和兩邊拉開的紅布幕
        if (y >= -3 && y <= 1 && z >= 24.5 - (abs((ax % 7) - 3.5) > 2 ? 0 : 1)) return z >= 26 ? '#f7c531' : fold;
        const edge = 9 + (z < 13 ? (13 - z) * 0.3 : (z - 13) * 0.2);
        if (y >= -5 && y <= -2 && ax >= (z >= 12 && z <= 13 ? 10.5 : edge)) return z >= 12 && z <= 13 && ax >= 9 ? '#f7c531' : fold;
        // 台上表演的人：張開雙手唱唱跳跳
        const shirt = '#35b6e8';
        return person(x, y, z - 6, { r: 4.5, leg: 4, body: 6, tw: 3, hair: '#c9722c', style: 'crop', top: shirt, pants: '#f7c531', shoes: '#ffffff', arms: false })
          || arm(x, y, z, [-3.5, 0, 14], [-7.5, 1, 18], shirt)
          || arm(x, y, z, [3.5, 0, 14], [7.5, 1, 18], shirt);
      },
    },

    give: { swing: true,
      size: [29, 13, 30],
      at(x, y, z) {
        // 往右的箭頭：從左邊的人送給右邊的人
        if (abs(y) <= 1 && (x >= -5 && x <= 1 && z >= 23 && z <= 25 || x > 1 && x <= 6 && abs(z - 24) <= 6 - x)) return '#ffe14d';
        // 兩人中間的禮物
        if (abs(x) <= 3.5 && abs(y) <= 3.5 && z >= 8 && z <= 14) return abs(x) < 1 || z === 11 ? '#ffd23f' : '#e5383f';
        if (abs(y) <= 1 && z >= 15 && z <= 17 && abs(hypot(abs(x) - 1.8, z - 16) - 1.4) <= 0.7) return '#ffd23f';
        const left = '#2f7fe0', right = '#ff7fb0';
        return arm(x, y, z, [-9, 3.5, 11], [-3.5, 3.5, 9], left)
          || arm(x, y, z, [-9, -3.5, 11], [-3.5, -3.5, 9], left)
          || arm(x, y, z, [9, 3.5, 11], [4, 4, 12], right)
          || arm(x, y, z, [9, -3.5, 11], [4, -4, 12], right)
          || sideways(x, y, z, { cx: -9, dir: 1, style: 'crop', hair: '#5a3426', top: left, pants: '#3a4a7a', shoes: '#e5483f' })
          || sideways(x, y, z, { cx: 9, dir: -1, style: 'long', hair: '#c9722c', top: right, skirt: '#f2559a', shoes: '#8a5736' });
      },
    },

    fight: { swing: true,
      size: [29, 15, 25],
      at(x, y, z) {
        const gloves = ['#e5383f', '#2f6fe0'], brow = '#15161c';
        // 兩顆拳頭在正中間相撞，後面往上下炸開尖尖的星星
        const sz = z - 11, d = hypot(x, sz), a = atan2(abs(sz), abs(x)) / PI * 180;
        const ray = (at, long) => max(0, 1 - abs(a - at) / 12) * long;
        const reach = 4.5 + max(ray(90, 7.5), ray(62, 5.5), ray(30, 3));
        for (const [dir, color, hair] of [[1, gloves[0], '#5a3426'], [-1, gloves[1], '#e0a92e']]) {
          const X = x * dir;
          // 伸直的手臂和手套
          if (inBall(X, y, z, -2.5, 2.5, 11, 2.6, 2.6, 2.6)) return color;
          if (inBall(X, y, z, -5.2, 2.5, 11, 1, 1.9, 1.9)) return '#ffffff';
          const punch = arm(X, y, z, [-10, 3.5, 11], [-5.5, 2.5, 11], SKIN, 1.2);
          if (punch) return punch;
          // 另一手的手套收在後面
          if (inBall(X, y, z, -12, -2, 9, 2)) return color;
          // 前腳彎、後腳蹬
          if (inBall(X, y, z, -13, -2, 0.8, 1.8, 1.4, 1.3) || inBall(X, y, z, -6.5, 2, 0.8, 1.8, 1.4, 1.3)) return '#e5483f';
          const pants = dir > 0 ? '#c92a34' : '#27589c';
          if (rod(X, y, z, [-13, -2, 1], [-11, -1.5, 7], 1.3) || rod(X, y, z, [-7.5, 2, 1], [-7, 2, 4.5], 1.3) || rod(X, y, z, [-7, 2, 4.5], [-10, 1.5, 7], 1.3)) return pants;
          // 側臉：往下斜的眉毛、生氣的嘴；頭髮只長在頭頂和後面，眉毛才看得清楚
          const front = X + 10 - max(0, z - 7) * 0.2, Z = z - 16;
          const skull = (dy, grow = 0) => inBall(front, y + dy, z, 0, 0, 16, 3.8 + grow, 4.3 + grow, 4 + grow);
          if (skull(0, 0.8) && (Z >= 4 || front <= -0.5 && Z >= 1 || front <= -2 && Z >= -2)) return hair;
          if (y > 0 && skull(-0.9) && !skull(1.2)) {
            if (front >= 0 && front <= 4 && abs(Z - (3.6 - front * 0.55)) <= 0.6) return brow;
            if (front >= 0.5 && front <= 3.5 && Z === 1) return SKIN;
            if (front >= 2 && Z === -2) return '#7a1f2a';
          }
        }
        if (y >= 0 && y <= 1 && d <= reach) return d < 4 ? '#ffffff' : '#ffd23f';
        if (z < 7) return null;
        const own = { r: 4, leg: 7, body: 6, tw: 2.8, lean: 0.2, style: 'none', top: '#f4f4f8' };
        return sideways(x, y, z, { ...own, cx: -10, dir: 1, pants: '#c92a34' })
          || sideways(x, y, z, { ...own, cx: 10, dir: -1, pants: '#27589c' });
      },
    },

    pull: { swing: true,
      size: [29, 11, 25],
      at(x, y, z) {
        const shirt = '#3fae5a';
        // 繩子從箱子拉到手上，尾巴多出一小段
        if (rod(x, y, z, [-9, 0, 6], [2, 0, 9.5], 0.9)) return '#fff0c0';
        const box = carton(x, y, z, -14, -9, 9);
        if (box) return z === 6 ? '#fff0c0' : box; // 箱子上綁一圈繩子
        // 兩腳一前一後往前頂，身體往後仰
        for (const [footX, side] of [[1, 2.2], [6, -2.2]]) {
          if (inBall(x, y, z, footX - 0.8, side, 0.8, 2.2, 1.5, 1.3)) return '#e5483f';
          if (rod(x, y, z, [footX, side, 1], [7, side, 6.5], 1.4)) return '#3a4a7a';
        }
        const body = z >= 6 ? sideways(x, y, z, { cx: 7, dir: -1, lean: -0.3, style: 'crop', hair: '#5a3426', top: shirt, pants: '#3a4a7a' }) : null;
        return arm(x, y, z, [8, 3.5, 11], [1, 1.5, 9.5], shirt)
          || arm(x, y, z, [8, -3.5, 11], [3, -1.5, 9.5], shirt)
          || body;
      },
    },

    push: { swing: true,
      size: [29, 11, 25],
      at(x, y, z) {
        const shirt = '#f57c20';
        // 比人還高的大箱子
        const box = carton(x, y, z, 3, 14, 18);
        if (box) return box;
        // 後腳蹬直、前腳彎著，整個人往箱子倒
        if (inBall(x, y, z, -12, -2.2, 0.8, 2.2, 1.5, 1.3) || inBall(x, y, z, -4.5, 2.2, 0.8, 2.2, 1.5, 1.3)) return '#e5483f';
        if (rod(x, y, z, [-13, -2.2, 1], [-8, -2.2, 6.5], 1.4)) return '#3a4a7a';
        if (rod(x, y, z, [-5.5, 2.2, 1], [-4.5, 2.2, 4], 1.4) || rod(x, y, z, [-4.5, 2.2, 4], [-8, 2.2, 6.5], 1.4)) return '#3a4a7a';
        const body = z >= 6 ? sideways(x, y, z, { cx: -8, dir: 1, lean: 0.4, style: 'crop', hair: '#3c2a22', top: shirt, pants: '#3a4a7a' }) : null;
        return arm(x, y, z, [-6, 3.5, 11], [2, 3, 12], shirt)
          || arm(x, y, z, [-6, -3.5, 11], [2, -3, 12], shirt)
          || body;
      },
    },
  });
}
