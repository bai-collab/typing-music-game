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
  });
}
