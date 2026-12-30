// 對戰用的圖：玩家和怪物。名稱前面加 @，才不會和英文單字撞名。
// 沒有圖的單字，對手就從怪物裡挑一隻。怪物一律是黑色的，學生才不會以為牠就是那個單字的意思。

const PLAYER = '@player';
const MONSTERS = ['@slime', '@ghost', '@bat', '@mushroom', '@eyeball', '@cactus', '@robot', '@dragon'];

{
  const WHITE = '#fbf7ee', DARK = '#2b2233';

  // 生氣的眼睛：中心離正中間 ex、高度 ez，眉毛往中間斜下去
  function angryEye(x, z, ex, ez, r = 2.3, ball = '#e5483f') {
    const a = abs(x) - ex, b = z - ez;
    if (abs(b - r * 0.7 - a * 0.6) < 0.9 && abs(a) <= r + 0.6) return DARK;
    if (hypot(a, b) > r || b > r * 0.7 + a * 0.6) return null;
    return hypot(a + 0.5, b + 0.4) < r * 0.5 ? ball : WHITE;
  }

  // 張開的嘴，上排有尖牙
  function fangs(x, z, mz, half, tall = 3) {
    if (abs(x) > half || z > mz || z <= mz - tall) return null;
    return z > mz - tall / 2 && floor(abs(x)) % 3 === 1 ? WHITE : '#6e2338';
  }

  Object.assign(SPRITES, {
    // 戴尖帽、拿法杖的小魔法師
    [PLAYER]: {
      size: [27, 21, 30],
      at(x, y, z) {
        // 法杖
        if (inBall(x, y, z, 10.5, 5, 21, 2.6)) return inBall(x, y, z, 10.5, 5, 21.5, 1.4) ? '#fff6c4' : '#ffd23f';
        if (hypot(x - 10.5, y - 5) < 1.1 && z >= 1 && z < 20) return '#8a5736';
        // 帽子
        if (z >= 20) {
          const lean = (z - 20) * 0.25, r = 7 * (1 - (z - 20) / 10.5);
          if (z <= 20 && hypot(x, y) < 10) return '#2f5fc4';
          if (hypot(x + lean, y) < r) return z <= 22 ? '#ffd23f' : '#3f7be0';
        }
        // 頭
        if (inBall(x, y, z, 0, 0, 15.5, 6.6, 6, 6)) {
          if (y > 3) {
            if (hypot(abs(x) - 2.6, z - 15.5) < 1.2) return DARK;
            if (hypot(abs(x) - 4.4, z - 13) < 1.1) return '#f59b8a';
            if (z === 12 && abs(x) < 1.6) return '#a8443f';
          }
          return y < 0 || z > 18 ? '#7a4a28' : '#ffd9b3';
        }
        // 手和袖子
        if (inBall(x, y, z, 9.6, 4.5, 8.5, 1.9)) return '#ffd9b3';
        if (inBall(x, y, z, 7, 2.5, 8, 3, 2.8, 2.4) || inBall(x, y, z, -7, 1.5, 7, 2.6, 2.6, 3)) return '#3f7be0';
        // 長袍
        const wide = 8.4 - z * 0.38;
        if (z >= 1 && z < 11 && hypot(x, y * 1.15) < wide) {
          if (z === 6) return y > 3 && abs(x) < 1.5 ? '#fff6c4' : '#ffd23f';
          return z <= 2 ? '#2f5fc4' : '#3f7be0';
        }
        if (z === 0 && inBall(abs(x), y, 0, 3.4, 2.5, 0, 2.6, 3.6, 1)) return '#6b4a31';
        return null;
      },
    },

    '@slime': {
      size: [27, 23, 20],
      at(x, y, z) {
        const drip = 1 + 0.05 * Math.sin(atan2(y, x) * 5);
        if (!inBall(x, y, z, 0, 0, 3, 13 * drip, 11 * drip, 16)) return null;
        if (y > 2) {
          const eye = angryEye(x, z, 4.5, 10.5, 2.8, DARK) ?? fangs(x, z, 5.5, 4);
          if (eye) return eye;
        }
        if (inBall(x, y, z, -6, 3, 15, 2.6, 4, 2)) return '#d9ffb0';
        return z < 3 ? '#4fae4a' : '#74cf4c';
      },
    },

    '@ghost': {
      size: [23, 19, 29],
      at(x, y, z) {
        if (inBall(abs(x), y, z, 9.5, 4, 14, 2.2, 3.4, 2.4)) return '#e9e4ff';
        const angle = atan2(y, x), hem = 2.2 + 2.2 * Math.sin(angle * 7);
        const body = z >= 18 ? inBall(x, y, z, 0, 0, 18, 9, 8, 10.5) : hypot(x / 9.3, y / 8.2) <= 1 && z >= hem;
        if (!body) return null;
        if (y > 2) {
          const face = angryEye(x, z, 3.8, 20, 2.5, '#7b3fd0') ?? fangs(x, z, 14.5, 3, 4);
          if (face) return face;
        }
        return z < 7 ? '#b9aef0' : z < 13 ? '#d3cbfa' : '#efeaff';
      },
    },

    '@bat': {
      size: [30, 13, 25],
      at(x, y, z) {
        const a = abs(x);
        if (a > 5 && abs(y + 1) <= 1) {
          const top = 21 - abs(a - 9.5) * 0.7, low = 9 + abs((a - 5) % 5 - 2.5) * -1.6 + (a - 5) * 0.35 + 3;
          if (z <= top && z >= low) return z > top - 1.6 || abs((a - 5) % 5) < 0.7 ? '#4a2f78' : '#8a5bc8';
        }
        if (abs(a - 4) + (z - 18) * 0.5 < 3 && z >= 17 && z <= 23 && abs(y) <= 1.5) return y > 0.5 && abs(a - 4) < 1 ? '#f59bb0' : '#5b3a94';
        if (inBall(x, y, z, 0, 0, 11.5, 7.2, 6, 7.5)) {
          if (y > 2.5) {
            const face = angryEye(x, z, 3, 13, 2.2, '#ff3b30') ?? fangs(x, z, 8.8, 2.6);
            if (face) return face;
          }
          return z < 8 ? '#7a4fb8' : '#5b3a94';
        }
        return inBall(a, y, z, 2.6, 1.5, 1.8, 1.4, 2, 2.6) ? '#f0a63c' : null;
      },
    },

    '@mushroom': {
      size: [27, 27, 26],
      at(x, y, z) {
        if (z >= 11 && inBall(x, y, z, 0, 0, 11, 13.2, 13.2, 14)) {
          if (z < 12) return '#f3dcc0';
          const eye = y > 4 ? angryEye(x, z, 4.4, 16, 2.7, DARK) : null;
          if (eye) return eye;
          const spot = [[-10.5, 2, 18, 2.8], [10.5, 1, 18, 3], [-1, 4, 24, 3.2], [5, -9, 17, 3.2], [-7, -8, 17, 3]];
          return spot.some(([a, b, c, r]) => inBall(x, y, z, a, b, c, r)) ? '#f3dcc0' : '#d8433c';
        }
        if (z < 12 && hypot(x, y) < 7.8 - abs(z - 4) * 0.12) {
          if (y > 3) {
            const face = fangs(x, z, 6.5, 3, 4);
            if (face) return face;
          }
          return z < 2 ? '#d9b98f' : '#f6e3c5';
        }
        return null;
      },
    },

    '@eyeball': {
      size: [25, 25, 27],
      at(x, y, z) {
        if (z < 6 && hypot(x, y) > 4 && hypot(x, y) < 10 - z * 0.5 && slice(x, y, 12) % 2) return z < 1 ? '#8a2f5c' : '#c0487f'; // 觸手
        if (!inBall(x, y, z, 0, 0, 15, 11.6)) return null;
        const look = hypot(x, z - 14.5);
        if (z > 19 - (y > 0 ? abs(x) * -0.25 : 0) + (y > 0 ? 0 : -6)) return z > 24 ? '#a63a6c' : '#c0487f'; // 眼皮
        if (y > 0) {
          if (look < 2.6) return DARK;
          if (hypot(x + 2, z - 17) < 1.3) return WHITE;
          if (look < 5.6) return look > 4.6 ? '#b8860b' : '#ffc93c';
          if (abs(abs(x) - 8 - Math.sin(z)) < 0.6) return '#ef8f8f';
        }
        return z < 6 ? '#e2d3cf' : '#fdf6f0';
      },
    },

    '@cactus': {
      size: [27, 15, 30],
      at(x, y, z) {
        if (z < 6) {
          if (hypot(x, y) > 6.2 + z * 0.22) return null;
          return z === 5 ? (hypot(x, y) < 5.5 ? '#6b4a31' : '#e08a4f') : '#c96f3a';
        }
        if (inBall(x, y, z, 2, 1, 28, 2.6, 2.6, 1.8)) return z === 28 && hypot(x - 2, y - 1) < 1 ? '#ffd23f' : '#ff7fb0';
        const trunk = z < 22 ? hypot(x, y) < 6 : inBall(x, y, z, 0, 0, 22, 6, 6, 6);
        const arm = (side, base) => {
          const a = x * side;
          return a > 4 && a < 12 && hypot(y, z - base) < 2.5 || hypot(a - 10.3, y) < 2.5 && z >= base && z < base + 7;
        };
        if (!trunk && !arm(1, 14) && !arm(-1, 11)) return null;
        if (y > 2 && trunk) {
          const face = angryEye(x, z, 2.7, 19, 2, DARK) ?? fangs(x, z, 14.8, 2.4);
          if (face) return face;
        }
        if (trunk && z % 4 === 1 && slice(x, y, 10) % 3 === 0) return '#f2ffd0';
        return slice(x, y, 14) % 2 && trunk ? '#3b9a4e' : '#4fb45f';
      },
    },

    '@robot': {
      size: [25, 17, 30],
      at(x, y, z) {
        const a = abs(x);
        if (hypot(x, y) < 1 && z >= 26 && z < 28) return '#8d99a6';
        if (inBall(x, y, z, 0, 0, 28.4, 1.8)) return '#e5483f';
        if (z >= 16 && z < 26 && a <= 8 && abs(y) <= 6.5) {
          if (y > 5) {
            const face = angryEye(x, z, 3.8, 21.5, 2.2, '#ff3b30');
            if (face) return face;
            if (z >= 17 && z <= 18 && a <= 5) return floor(x + 20) % 2 ? '#3a4653' : '#dfe7ee';
          }
          return z === 25 || a > 7 ? '#8d99a6' : '#b4c0cc';
        }
        if (a > 8 && a <= 9.5 && abs(y) < 2 && abs(z - 21) < 2) return '#f0a63c';
        if (z >= 4 && z < 15 && a <= 7 && abs(y) <= 5.5) {
          if (y > 4.5 && hypot(x, z - 10) < 2.6) return hypot(x, z - 10) < 1.4 ? '#c9f36b' : '#3a4653';
          return z === 4 ? '#6f7c89' : '#9ba8b5';
        }
        if (z === 15 && hypot(x, y) < 3) return '#6f7c89';
        if (inBall(a, y, z, 9.5, 1, 11, 2.1, 2.4, 3.4)) return '#8d99a6';
        if (inBall(a, y, z, 10.2, 3, 6.5, 2.2)) return '#f0a63c';
        if (z < 4 && a >= 2 && a <= 6 && y > -4 && y < 6) return z < 2 ? '#3a4653' : '#6f7c89';
        return null;
      },
    },

    '@dragon': {
      size: [29, 27, 30],
      at(x, y, z) {
        const a = abs(x);
        if (hypot(a - 4 - (z - 24) * 0.25, y - 1) < 1.7 - (z - 24) * 0.2 && z >= 23 && z < 30) return '#ffe9a8'; // 角
        // 翅膀
        if (a > 4 && a <= 14 && abs(y + 4) <= 1 && z >= 10 + abs((a - 4) % 4 - 2) && z <= 23 - abs(a - 10) * 0.8) return (a - 4) % 4 < 0.8 ? '#b8342f' : '#ffb347';
        // 頭和鼻子
        if (inBall(x, y, z, 0, 9, 17, 4.6, 4, 3.4)) {
          if (y > 11 && hypot(a - 1.8, z - 18.5) < 0.8) return DARK;
          if (y > 10 && z >= 14 && z <= 15) return floor(a) % 2 ? WHITE : '#6e2338';
          return '#f0695a';
        }
        if (inBall(x, y, z, 0, 3, 20, 7.2, 6.4, 6)) return (y > 4 && angryEye(x, z, 4, 22, 2, DARK)) || '#e5483f';
        // 身體、腳、尾巴
        if (inBall(x, y, z, 0, 0, 8, 7.6, 7, 9)) return y > 2 && a < 4.6 ? (z % 3 ? '#ffd98a' : '#f0b95c') : '#e5483f';
        if (inBall(a, y, z, 5.6, 4, 1.6, 3, 4.6, 2.4)) return y > 6.5 && z < 2 ? '#ffe9a8' : '#c93a34';
        if (inBall(a, y, z, 7, 5, 10, 2, 3, 2)) return '#c93a34';
        if (y < -4 && hypot(x, z - 3 - (-y - 4) * 0.35) < 3.4 + (y + 4) * 0.25) return y < -11 ? '#ffb347' : '#e5483f';
        return null;
      },
    },
  });

  // 把怪物塗黑：原本的顏色只留深淺，眼睛和牙齒維持原色。outline 是外圍的淺色細邊，在深色背景上才看得到。
  const KEEP = [WHITE, '#ff3b30', '#7b3fd0', '#ffc93c'];
  const blacken = color => {
    if (!color || KEEP.includes(color)) return color;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const gray = floor(14 + (r * 0.3 + g * 0.59 + b * 0.11) * 0.2).toString(16).padStart(2, '0');
    return `#${gray.repeat(3)}`;
  };
  for (const name of MONSTERS) {
    const { at } = SPRITES[name];
    SPRITES[name].at = (x, y, z) => blacken(at(x, y, z));
    SPRITES[name].outline = '#8fa3a8';
  }
}

// 全班一起打的大魔王（只有打大魔王的畫面會用；不放進 MONSTERS，單人練習的對手不會變）。
// @boss 是平常的樣子，@boss-rage 是血量剩四分之一以下狂暴的樣子：同一個身形，換成紅色、腳邊冒火。
{
  const demon = tone => ({
    size: [30, 21, 30],
    swing: true,
    at(x, y, z) {
      const a = abs(x);
      // 往上彎的大角
      const horn = hypot(a - 5.5 - max(0, z - 21) * 0.95 + max(0, z - 26) * 1.5, y - 0.5);
      if (z >= 19 && z <= 29 && horn < 2.4 - max(0, z - 22) * 0.22) return z >= 27 ? '#ffffff' : z % 3 ? '#ffe9a8' : '#d9b56a';
      // 金王冠
      if (z >= 25 && a <= 4 && y >= 1 && y <= 4) {
        if (z === 25) return y > 2.5 && a < 1 ? '#e5483f' : '#e0a92e';
        if (a < 1 && z <= 29 || abs(a - 3.5) < 0.6 && z <= 27) return '#ffd23f';
      }
      // 頭
      if (inBall(x, y, z, 0, 1, 19.5, 6.8, 6, 5.6)) {
        if (y > 4) {
          const brow = z - 21.2 - (a - 3) * 0.55;
          if (abs(brow) < 0.8 && a < 6) return '#1a1024';
          if (hypot(a - 2.8, z - 20) < 1.7 && brow < 0) return hypot(a - 2.8, z - 20) < 0.8 ? '#ffffff' : tone.eye;
          if (a <= 4.2 && z >= 15 && z <= 17) return (z === 17 || z === 15) && floor(a) % 2 === 0 ? '#ffffff' : '#3a0d1c';
        }
        return z > 22 ? tone.dark : tone.skin;
      }
      // 肩甲和尖刺
      if (inBall(a, y, z, 9, 0, 14, 4.2, 4.4, 3.4)) return z > 15 ? '#8d99a6' : '#3a3352';
      if (hypot(a - 10.5, y) < (21 - z) * 0.45 && z >= 16 && z <= 20) return '#ffe9a8';
      // 翅膀
      if (a > 6 && a <= 14.5 && abs(y + 6) <= 1) {
        const top = 27 - abs(a - 11) * 1.3, low = 8 + abs((a - 6) % 4 - 2) * 1.6;
        if (z <= top && z >= low) return z > top - 1.8 || (a - 6) % 4 < 0.9 ? tone.bone : tone.wing;
      }
      // 胸口寶石和身體盔甲
      if (inBall(x, y, z, 0, 5.6, 10.5, 2.4, 1.8, 2.4)) return inBall(x, y, z, -0.6, 6.4, 11.2, 1) ? '#ffffff' : tone.gem;
      if (inBall(x, y, z, 0, 0, 9, 8.4, 6.4, 7.6)) {
        if (z >= 14) return '#ffd23f';
        if (z >= 5 && z <= 6) return '#ffd23f';
        return y > 3 && a < 6 ? '#4a4168' : '#2f2848';
      }
      // 大手和爪子
      if (inBall(a, y, z, 11.5, 3, 7.5, 2.8, 3.2, 3)) return tone.skin;
      if (abs(a - 11.5 - (floor(y) % 2)) < 2 && y >= 4 && y <= 8 && z >= 3 && z <= 5) return y > 6 ? '#ffffff' : tone.dark;
      // 腳
      if (inBall(a, y, z, 5, 1, 1.6, 3.6, 5, 2.8)) return y > 4.5 && z < 2 ? '#ffe9a8' : tone.dark;
      if (tone.fire && hypot(a - 11.5, y - 2) < 3 - z * 0.5 + 0.8 * Math.sin(z * 2 + x) && z <= 4) return z < 2 ? '#ffd23f' : '#ff7a1f';
      return null;
    },
    outline: tone.outline,
  });
  Object.assign(SPRITES, {
    '@boss': demon({ skin: '#8a5bc8', dark: '#5b3a94', wing: '#a82f4a', bone: '#4a1f3c', eye: '#ff3b30', gem: '#58e0d8', outline: '#cdb8f0' }),
    '@boss-rage': demon({ skin: '#e5483f', dark: '#a12b2b', wing: '#ff9a2e', bone: '#8a2f1f', eye: '#ffd23f', gem: '#fff6c4', outline: '#ffd23f', fire: true }),
  });
}
