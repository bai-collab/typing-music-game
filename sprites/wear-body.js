// 穿戴、交通、身體部位。開場角度看得到 +y 面和 -x 面，重要的東西放這兩邊。
{
  const SKIN = '#f4c29b';
  // 朝正面（+y）的表面：往前一步就沒東西了
  const frontOf = (inside, x, y, z) => y > 0 && !inside(x, y + 1.2, z);

  // 點到線段的距離，手指、車架、手臂都用它
  const seg = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const t = max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    return hypot(px - ax - dx * t, pz - az - dz * t);
  };

  Object.assign(SPRITES, {
    hat: { // 草帽：寬帽簷、圓帽頂、紅帽帶加蝴蝶結
      size: [29, 29, 15],
      at(x, y, z) {
        const r = hypot(x, y);
        const straw = floor(r / 1.6) % 2 ? '#d9ab4b' : '#efcb6e';
        // 蝴蝶結掛在正面偏左
        const bx = x + 4;
        if (y >= 6 && y <= 10 && abs(bx) <= 4 && abs(z - 4.5) <= 0.7 + abs(bx) * 0.45) return abs(bx) < 1 ? '#a92c30' : '#e5483f';
        if (y >= 8 && y <= 12 && z >= 2 && z <= 3 && abs(abs(bx) - 1.8 - (y - 8) * 0.35) < 1) return '#e5483f';
        if (z <= 1 || z === 2 && r > 12.4) return r <= 14.3 ? straw : null;
        if (z <= 6) return r <= 8.6 ? (r > 6.5 ? '#e5483f' : straw) : null;
        return inBall(x, y, z, 0, 0, 7, 8, 8, 7) ? straw : null;
      },
    },

    car: { // 紅色小轎車，車頭朝 -x
      size: [30, 15, 17],
      at(x, y, z) {
        const wheel = hypot(abs(x) - 9, z - 3.6);
        if (abs(y) >= 5 && wheel <= 3.8) return wheel < 1.6 ? '#e8ecf2' : '#3a3f4f';
        if (abs(y) >= 5 && wheel <= 4.8 || z < 2) return null;
        if (z <= 8) {
          if (abs(x) > 13.5 && (z > 7 || abs(y) > 5.5) || abs(y) > 6.5) return null;
          if (z <= 3) return abs(x) > 13 ? '#c9ced8' : '#8f222b';
          if (x < -13 && z >= 5 && z <= 6) return abs(y) >= 3 ? '#fff6a8' : '#c9ced8'; // 車頭燈和水箱罩
          if (x > 13 && z >= 5 && z <= 6 && abs(y) >= 3) return '#ffb03a';
          return '#e3343c';
        }
        const from = -7 + (z - 9) * 0.7, to = 10 - (z - 9) * 0.7;
        if (x < from || x > to || abs(y) > 6 - (z - 9) * 0.25) return null;
        if (z >= 15 || z === 9) return '#e3343c';
        if (x < from + 1.5 || x > to - 1.5) return abs(y) < 4.5 ? '#9fdcf0' : '#e3343c';
        return abs(y) > 4 && abs(x - 1.5) >= 1 ? '#9fdcf0' : '#e3343c';
      },
    },

    face: {
      size: [25, 21, 25],
      at(x, y, z) {
        const skin = (a, b, c) => inBall(a, b, c, 0, 0, 11, 10.5, 9, 11);
        const hair = inBall(x, y, z, 0, -0.5, 13, 11.6, 10, 11.8)
          && (y < 1 || z > 18.5 - abs(x + 3) * 0.25 || abs(x) > 9 && z > 9);
        if (skin(x, y, z) && frontOf(skin, x, y, z) && !(hair && z > 16)) {
          const ex = abs(abs(x) - 4);
          if (ex < 1.5 && z >= 10 && z <= 13) return (x === -5 || x === 3) && z === 13 ? '#ffffff' : '#2b2e3a';
          if (ex < 2.5 && z === 15 + (ex < 1.5)) return '#7a4526';
          if (hypot(abs(x) - 6.5, z - 7.5) < 2) return '#f58a8a';
          if (abs(x) <= 5 && z <= 7 && z >= 3.6 + (x / 3.2) ** 2) return z === 7 ? '#ffffff' : '#c4303d'; // 露出上排牙齒的笑嘴
        }
        if (abs(x) < 1.5 && z >= 8 && z <= 9 && y > 0 && y <= 10 && skin(x, y - 1.5, z)) return '#eaa57f';
        if (hair) return (floor((x + 20) / 3) % 2) ? '#8a4f2a' : '#7a4222';
        if (skin(x, y, z)) return SKIN;
        return inBall(abs(x), y, z, 10.5, 0, 10, 2, 2, 3) ? '#eaa57f' : null;
      },
    },

    bag: { // 手提包：上窄下寬、拱形提把、掀蓋和金釦
      size: [27, 13, 26],
      at(x, y, z) {
        const wide = 13.2 - z * 0.22, deep = 6 - z * 0.14;
        if (z <= 16 && abs(x) <= wide && abs(y) <= deep) {
          const front = abs(y) > deep - 1.2;
          const flap = z >= 9 + (abs(x) / 6) ** 2;
          if (front && abs(x) < 2.2 && z >= 8 && z <= 11) return abs(x) < 1 && z >= 9 && z <= 10 ? '#8a5a1e' : '#ffd95a';
          if (flap) return front && z < 10.2 + (abs(x) / 6) ** 2 ? '#8f3f22' : '#b9532c';
          if (z === 3 && front) return '#f7c58a';
          return '#e27a3f';
        }
        const arch = hypot(x, (z - 15) * 0.95);
        if (z > 15 && abs(y) <= 1.5 && arch >= 6 && arch <= 9.3) return '#8f3f22';
        return (abs(abs(x) - 7.5) <= 1.5 && z >= 13 && z <= 16 && abs(abs(y) - deep) <= 1) ? '#ffd95a' : null;
      },
    },

    jacket: { // 綠夾克：立領、銀拉鍊、兩隻張開的袖子
      size: [29, 11, 25],
      at(x, y, z) {
        const green = '#35b877', dark = '#1f7a4e';
        const body = abs(x) <= 7 && abs(y) <= 4 && z <= 20 - max(0, abs(x) - 5) * 0.7;
        if (body) {
          if (y > 2.5) {
            if (z >= 13 && abs(x) < (z - 13) * 0.55) return abs(x) < (z - 13) * 0.55 - 1.3 ? '#fff6e6' : '#c9f0da';
            if (abs(x) < 0.6) return z % 2 ? '#e8ecf2' : '#8d95a5';
            if (abs(x) < 1.6 && z < 13) return '#e8ecf2';
            if (z >= 5 && z <= 10 && abs(abs(x) - 4 - (10 - z) * 0.4) < 0.8) return '#14553a';
          }
          return z <= 2 ? dark : green;
        }
        if (abs(x) <= 6 && abs(y) <= 4 && z > 19 && z <= 23) { // 領子
          const open = abs(x) < (z - 18) * 0.7;
          if (y > 1 && open) return null;
          return abs(y) > 2 || abs(x) > 4 ? '#c9f0da' : null;
        }
        const sleeve = seg(abs(x), z, 8, 17, 12.6, 3);
        return sleeve <= 2 && abs(y) <= 2.4 && z >= 2 ? (z <= 5 ? '#c9f0da' : '#23875a') : null;
      },
    },

    dress: { // 掛在衣架上的蓬裙洋裝
      size: [27, 27, 29],
      at(x, y, z) {
        const r = hypot(x, y), pink = '#f2669a';
        const pleat = 1 + 0.07 * Math.cos(atan2(y, x) * 10);
        if (z <= 13) {
          if (r > (13 - z * 0.64) * pleat) return null;
          if (z <= 1) return '#fff1f6';
          return (floor(atan2(y, x) / PI * 10 + 40) % 4 === 0 && z % 5 === 3) ? '#fff1f6' : pink;
        }
        const flat = hypot(x, y * 1.5);
        if (z <= 15) return flat <= 5.2 ? '#ffd95a' : null; // 腰帶
        if (z <= 21) {
          if (flat <= 5 + (z - 16) * 0.35) return y > 1 && z >= 19 && abs(x) < (z - 18) * 1.1 ? '#fff1f6' : pink;
        }
        if (inBall(abs(x), y, z, 7.5, 0, 20, 3.5, 3, 2.8)) return '#ff9cc0';
        // 衣架
        if (abs(y) > 0.5) return null;
        if (z >= 22 && z <= 23 && abs(x) <= 7 && abs(z - 23.6 + abs(x) * 0.25) < 0.9) return '#c98f4f';
        const hook = hypot(x, z - 26);
        return (hook >= 1.4 && hook <= 2.7 && !(x < 0 && z < 26)) || (abs(x) < 0.6 && z >= 22 && z <= 24) ? '#e8ecf2' : null;
      },
    },

    jeans: { // 直筒牛仔褲：橘色縫線、口袋、淺色反摺
      size: [21, 9, 30],
      at(x, y, z) {
        const blue = '#4a82cc', stitch = '#ffab40', ax = abs(x);
        if (z <= 3) return ax >= 2 && ax <= 9.6 && abs(y) <= 4 ? (z === 3 ? '#8fb6e8' : '#bcd8f5') : null;
        const inside = z >= 20 ? ax <= 9 : ax >= 2.5 && ax <= 9;
        if (!inside || abs(y) > 3) return null;
        if (z >= 27) {
          if (abs(y) > 2 && ax < 1.5) return '#ffd95a';
          return ax === 4 || ax === 8 ? '#2f5590' : '#3a6cb0';
        }
        if (z === 26) return stitch;
        if (abs(y) > 2) {
          const pocket = hypot(ax - 9, z - 26);
          if (y > 0 && pocket >= 3.8 && pocket <= 5) return stitch;
          if (y < 0 && z >= 19 && z <= 24 && ax >= 2 && ax <= 7) return ax === 2 || ax === 7 || z === 19 ? stitch : '#3a6cb0';
          if (y > 0 && x === 1 && z >= 20) return stitch;
          if (ax === 0 && z >= 20) return '#3a6cb0';
          if (ax === 8 && z < 20) return stitch;
        }
        return blue;
      },
    },

    pants: { // 卡其長褲：褲管外張、深色皮帶和大金釦
      size: [27, 9, 28],
      at(x, y, z) {
        const ax = abs(x), khaki = '#d3ad6c';
        const spread = max(0, 19 - z) * 0.27;
        const inside = z >= 19 ? ax <= 7.5 : ax >= 0.5 + spread && ax <= 7.5 + spread;
        if (!inside || abs(y) > (z >= 19 ? 3.5 : 3)) return null;
        if (z >= 24 && z <= 26) {
          if (y > 2 && ax <= 3) return ax <= 1 && z === 25 ? '#6b4128' : '#ffd95a';
          return '#6b4128';
        }
        if (z === 27) return ax === 5 ? '#6b4128' : khaki;
        if (abs(y) > 2) {
          if (z >= 18 && abs(ax - 7.5 + (23 - z) * 0.55) < 0.6) return '#8f6f3c';
          if (z < 18 && abs(ax - 4 - spread) < 0.6) return '#ecd096';
          if (ax === 0 && z >= 19 && y > 0) return '#8f6f3c';
        }
        return z <= 1 ? '#b08d52' : khaki;
      },
    },

    shoes: { // 一雙球鞋，鞋頭朝 -x
      size: [29, 19, 14],
      at(x, y, z) {
        const one = (X, Y) => {
          if (abs(Y) > 3.6 || X < -12 || X > 11) return null;
          const round = max(0, -8 - X) * 0.7 + max(0, X - 9) * 0.8;
          if (abs(Y) > 3.6 - round) return null;
          if (z <= 2) return z === 2 && abs(Y) > 2.5 ? '#e5483f' : '#f7f4ea';
          const top = X < -3 ? 6.5 + (X + 12) * 0.1 : X < 3 ? 7.5 + (X + 3) * 0.75 : 12;
          if (z > top - max(0, abs(Y) - 2)) return null;
          if (X >= 4 && z >= 10 && abs(Y) <= 2 && X <= 9) return z >= 11 ? null : '#2b2e3a'; // 鞋口
          if (X < -8) return '#f7f4ea'; // 鞋頭
          if (X >= -6 && X <= 3 && z > top - 2 && abs(Y) <= 2.5) return floor(X + 20) % 3 === 0 ? '#ffffff' : '#2457a6';
          if (X > 8 && z >= 9) return '#f7f4ea';
          if (abs(Y) > 2.3 && abs(z - 4 - max(0, X + 2) * 0.45) < 0.9 && X > -5) return '#f7f4ea';
          return '#3b8ae0';
        };
        return one(x - 2, y - 5) || one(x + 2, y + 5);
      },
    },

    bike: { // 側面朝 +y，輪子透空有輻條
      size: [30, 11, 23],
      at(x, y, z) {
        const ay = abs(y), frameColor = '#ff5a36';
        const line = (a, b, c, d, t = 0.7) => seg(x, z, a, b, c, d) < t;
        // 車架畫在輪子前面
        if (ay <= 1 && (line(-8.5, 6, -1.5, 6) || line(-8.5, 6, -4, 14) || line(-1.5, 6, -4.5, 15.5) || line(-4, 14, 5, 15)
          || line(-1.5, 6, 5.5, 13) || line(8.5, 6, 4.5, 18))) return frameColor;
        for (const hub of [-8.5, 8.5]) {
          const dx = x - hub, dz = z - 6.2, r = hypot(dx, dz);
          if (r > 6.4) continue;
          if (r > 4.9) return ay <= 1 ? '#5a6280' : null;
          if (r < 1.2) return ay <= 1 ? '#c9ced8' : null;
          if (y === 0 && (abs(dx) < 0.6 || abs(dz - 0.2) < 0.6)) return '#e8ecf2';
        }
        if (x >= -7.5 && x <= -2 && z >= 16 && z <= 17 && ay <= (x > -4 ? 1 : 2)) return '#a9672f'; // 座墊
        if (hypot(x - 4.5, z - 19) < 1.3 && ay <= 5) return ay >= 3 ? '#2fb8e8' : '#e8ecf2'; // 把手
        if (x >= 0 && x <= 4 && z >= 18 && z <= 19 && ay >= 4 && ay <= 5) return '#2fb8e8';
        if (hypot(x + 1.5, z - 6) < 2 && ay <= 2) return '#c9ced8';
        if (y === 3 && abs(x - 0.5) < 2 && z >= 2 && z <= 3 || y === -3 && abs(x + 3.5) < 2 && z >= 9 && z <= 10) return '#ffd95a';
        if (y === 2 && line(-1.5, 6, 0.5, 3, 0.8) || y === -2 && line(-1.5, 6, -3.5, 9, 0.8)) return '#c9ced8';
        return null;
      },
    },

    nose: { // 大鼻子的臉：藍灰色刺蝟頭
      size: [25, 27, 29],
      at(x, y, z) {
        const Y = y + 3; // 整顆頭往後挪，前面留位置給鼻子
        const skin = (a, b, c) => inBall(a, b, c, 0, 0, 12, 10.5, 9, 12);
        const nose = (a, b, c) => c >= 8 && c <= 17 && abs(a) <= 1.4 && b > 5 && b <= 9 + (17 - c) * 0.65
          || inBall(a, b, c, 0, 12.5, 10.5, 3.2, 3.6, 3.2) || inBall(abs(a), b, c, 3, 10, 9.5, 1.9, 2.6, 2.2);
        if (nose(x, Y, z)) {
          if (z >= 8 && z <= 10 && abs(x) >= 2 && abs(x) <= 3 && !nose(x, Y + 2.2, z)) return '#5e1a12'; // 鼻孔
          return z >= 11 && z <= 12 && x === -1 && Y > 13 ? '#ffb59a' : '#ee765a';
        }
        const spike = [[-7, 2], [-2.5, 4], [2.5, 4], [7, 2], [-4.5, -3], [4.5, -3], [0, -1]]
          .some(([a, b]) => z >= 20 && hypot(x - a, Y - b) <= (28.5 - z - abs(a) * 0.4) * 0.45);
        const hair = inBall(x, Y, z, 0, -0.5, 14, 11.4, 9.8, 11.2)
          && (z > 20.5 || Y < -0.5 && z > 8 || abs(x) > 9 && z > 13 && Y < 4);
        if (skin(x, Y, z) && frontOf(skin, x, Y, z) && !hair) {
          const ex = abs(abs(x) - 5);
          if (ex < 1.5 && z >= 14 && z <= 16) return (x === -6 || x === 4) && z === 16 ? '#ffffff' : '#2b2e3a';
          if (ex < 2.5 && z === 18 + (ex < 1.5)) return '#34476a';
          if (hypot(abs(x) - 7.5, z - 9) < 1.8) return '#f58a8a';
          const smile = 2.5 + (abs(x) / 4) ** 2; // 兩邊翹高，才不會整個被鼻子擋住
          if (abs(x) <= 7 && z >= smile - 0.6 && z <= smile + 1.4) return '#b52b3a';
        }
        if (hair || spike) return floor((x + 20) / 3) % 2 ? '#56739f' : '#46608a';
        if (skin(x, Y, z)) return SKIN;
        return inBall(abs(x), Y, z, 10.5, 0, 11, 2, 2, 3) ? '#eaa57f' : null;
      },
    },

    eye: { // 膚色底盤上的大眼睛，兩面都畫
      size: [27, 9, 25],
      at(x, y, z) {
        const ay = abs(y), Z = z - 10;
        const lid = 8 * (1 - (x / 11.5) ** 2); // 杏仁形的上下眼皮
        if (ay <= 3 && abs(x) <= 11.5 && abs(Z) <= lid) {
          if (ay > 1.5) {
            if (hypot(x + 2, Z - 2.5) < 1.6) return '#ffffff';
            if (hypot(x, Z) < 3) return '#1d1a22';
            if (hypot(x, Z) < 6) return hypot(x, Z) < 4.6 ? '#a5622c' : '#7a421c';
          }
          if (ay <= 2.5 || hypot(x, Z) < 6) return '#fbfbff';
          return abs(x) > 8 ? '#f3d9d4' : '#fbfbff';
        }
        if (ay <= 2 && abs(x) <= 11.8 && Z > lid && Z <= lid + 1.8) return '#4a2a1c';
        // 睫毛往外翹
        if (ay <= 2 && [-9, -5.5, -2, 2, 5.5, 9].some(a => {
          const top = 8 * (1 - (a / 11.5) ** 2);
          return seg(x, Z, a, top + 1, a * 1.3, top + 5) < 0.75;
        })) return '#4a2a1c';
        return ay <= 1 && hypot(x / 13.5, (z - 12) / 12.8) <= 1 ? '#f8cba6' : null;
      },
    },

    ear: { // 一隻立起來的大耳朵，前後兩面都畫
      size: [19, 7, 27],
      at(x, y, z) {
        const ay = abs(y);
        // depth：離耳朵外緣往內幾格（負的就是在外面）；上寬、下窄、底下是圓耳垂
        const t = max(0, Math.min(1, (z - 4.5) / 12.5));
        const depth = z > 17 ? 9.4 - hypot(x, z - 17)
          : z < 4.5 ? 4.6 - hypot(x + 1.5, z - 4.5)
          : 4.6 + t * 4.8 - abs(x - 1.5 * t + 1.5);
        if (depth < 0) return null;
        // 金耳環
        if (ay === 3 && hypot(x + 1.5, z - 3.5) < 1.6) return x === -2 && z === 4 ? '#fff4b0' : '#ffc928';
        if (z < 7) return ay <= 2 ? SKIN : null;
        if (depth <= 2.4 && !(x < -3 && z < 16)) return SKIN; // 耳輪：凸出的一圈
        if (ay > 2) return null;
        const ring = hypot((x - 0.5) / 5, (z - 15) / 6.5);
        if (ay === 2 && hypot((x + 3) / 1.8, (z - 11.5) / 2.3) <= 1) return '#6e2a22'; // 耳洞
        if (ay === 2 && x <= -5 && z >= 9 && z <= 13) return SKIN;                      // 耳洞前的小凸起
        if (abs(ring - 0.82) < 0.19 && !(x < -1 && z > 9 && z < 19)) return '#ffd9bd';   // C 形耳骨
        return '#d9826a';
      },
    },

    head: { // 有脖子、衣領、黃髮箍和鮑伯頭
      size: [25, 21, 30],
      at(x, y, z) {
        if (z <= 5) { // 肩膀和衣領
          if (hypot(x / 12, y / 6) > 1 - max(0, z - 2) * 0.14) return z >= 4 && hypot(x, y) <= 3.6 ? '#e8ad85' : null;
          return y > 1 && z >= 2 && abs(abs(x) - 2.5 - (z - 2)) < 1.8 ? '#ffffff' : '#2fb0a0';
        }
        if (z <= 11 && hypot(x, y) <= 3.6 && !inBall(x, y, z, 0, 1, 18, 8.5, 7.5, 9)) return '#e8ad85';
        z -= 1; // 以下的高度都比實際低一格，讓脖子露出來
        const skin = (a, b, c) => inBall(a, b, c, 0, 1, 17, 8.5, 7.5, 9);
        const hair = inBall(x, y, z, 0, -0.5, 18.5, 11, 9.5, 10.5) || z >= 12 && z <= 17 && hypot(x / 11.5, (y + 1) / 8.5) <= 1;
        const face = y > 0 && abs(x) < 7.5 && z < 22 - max(0, x) * 0.2;
        if (hair && z >= 12 && !face) {
          if (inBall(x, y, z, 0, -0.5, 18.5, 11, 9.5, 10.5) && z >= 24 - abs(x) * 0.15 && y >= 0 && y <= 3.5) return '#ffd23f';
          return floor((x + 20) / 3) % 2 ? '#4f3550' : '#43293f';
        }
        if (skin(x, y, z)) {
          if (frontOf(skin, x, y, z)) {
            if (abs(abs(x) - 3) < 0.6 && z >= 16 && z <= 18) return '#2b2e3a';
            if (hypot(abs(x) - 5, z - 14) < 1.3) return '#f58a8a';
            if (abs(x) <= 2 && z === 12 || abs(x) === 2 && z === 13) return '#c4303d';
          }
          return SKIN;
        }
        return null;
      },
    },

    hand: { // 張開的右手，藍袖口
      size: [29, 7, 30],
      at(x, y, z) {
        const ay = abs(y), line = '#d99a73';
        if (z <= 6) return abs(x) <= 7 && ay <= 3 ? (z >= 5 ? '#ffffff' : '#3b8ae0') : null;
        if (ay > 2) return null;
        if (z <= 17) {
          const half = z < 10 ? 5.5 + (z - 7) * 0.8 : 8;
          if (x >= -half && x <= half + 0.5) {
            if (ay === 2 && (z === 16 && x > -6 || abs(hypot(x + 9, z - 8) - 7.5) < 0.6 && x > -5)) return line;
            return SKIN;
          }
        }
        const fingers = [[-6.5, 17, -10.5, 25], [-2, 17, -3, 28], [2.5, 17, 4.5, 27], [6.5, 16, 11.5, 22.5], [-5.5, 9.5, -12.5, 15]];
        return fingers.some((f, i) => seg(x, z, ...f) <= (i === 4 ? 2 : 1.55)) ? SKIN : null;
      },
    },

    leg: { // 短褲、兩條腿、襪子和球鞋
      size: [19, 13, 29],
      at(x, y, z) {
        const ax = abs(x), side = ax - 4.5;
        if (z <= 5 && abs(side) <= 3.2) {
          const reach = z <= 3 ? 6 : 3;
          if (y >= -3.5 && y <= reach && !(y > 4 && abs(side) > 2.3)) {
            if (z <= 1) return '#f7f4ea';
            if (y > 4.5) return '#f7f4ea';
            if (y > 1 && z >= 3 && abs(side) < 1.5) return '#ffffff';
            return '#e5483f';
          }
        }
        if (z >= 6 && z <= 9 && hypot(side, y) <= 2.8) return z === 8 ? '#e5483f' : '#ffffff';
        if (z >= 10 && z <= 19) {
          const r = 2.6 + (z >= 11 && z <= 14 && y < 0 ? 0.6 : 0);
          if (hypot(side, y) > r) return null;
          return y > 1.5 && z === 16 && abs(side) < 1.5 ? '#e0a07a' : SKIN;
        }
        if (z >= 20) {
          if (z <= 23 ? abs(side) > 3.4 : ax > 8) return null;
          if (abs(y) > 3.8 || abs(y) > 2.8 && (ax > 7 || z <= 23 && abs(side) > 2.5)) return null;
          if (z >= 27) return '#f7d52e';
          if (z <= 21) return '#1f7a4e';
          return '#2fa56b';
        }
        return null;
      },
    },

    mouth: { // 張開大笑的嘴
      size: [29, 9, 19],
      at(x, y, z) {
        const ay = abs(y), Z = z - 8.5;
        const u = (x / 14.2) ** 2;
        if (u > 1) return null;
        const top = 9.6 * sqrt(1 - u) - 2.6 * max(0, 1 - abs(x) / 4); // 上唇中間凹
        const low = -9 * sqrt(1 - u);
        if (Z > top || Z < low) return null;
        const hole = (x / 11) ** 2;
        const open = hole < 1 && Z < 4.6 * sqrt(1 - hole) && Z > -5.8 * sqrt(1 - hole);
        if (!open) return ay <= (top - Z < 1.5 || Z - low < 1.5 ? 2 : 3) ? (abs(Z - 6) < 0.6 && x >= -7 && x <= -4 || abs(Z + 7) < 0.6 && abs(x + 2) < 3 ? '#ff9a9a' : '#e3303f') : null;
        if (ay > 2) return null;
        if (Z > 4.6 * sqrt(1 - hole) - 3 && Z > 0.5) return abs(x) % 4 === 0 ? '#c5c9d8' : '#ffffff';
        if (hypot(x / 7.5, (Z + 6) / 4.5) <= 1) return abs(x) < 0.6 ? '#d85a78' : '#ff8098';
        if (ay > 1) return null;
        return '#6e1626';
      },
    },

    arm: { // 彎起來秀肌肉：短袖、上臂、前臂、拳頭
      size: [29, 9, 25],
      at(x, y, z) {
        const ay = abs(y);
        const fist = abs(x + 7.5) <= 4.5 && z >= 17 && z <= 24 && ay <= 3.8
          && !(abs(x + 7.5) > 3.5 && (z > 23 || z < 18));
        if (fist) {
          if (ay > 2.5 && x <= -5 && (z === 19 || z === 21)) return '#c98a66';
          if (ay > 2.5 && x > -8 && z >= 17 && z <= 19) return '#e8ad85';
          return SKIN;
        }
        if (hypot(seg(x, z, 6, 6.5, 14, 6.5), y) <= 4.6 && x > 5) return x < 7 ? '#ffffff' : '#3b8ae0';
        const upper = hypot(seg(x, z, -7, 3.5, 6, 5.5), y) <= 3.8;
        const bicep = inBall(x, y, z, 0, 0, 8.5, 5, 3.8, 4.5);
        const forearm = hypot(seg(x, z, -8, 3.5, -7.5, 17), y) <= 3 + max(0, 12 - z) * 0.12;
        if (bicep && y > 2 && abs(hypot(x, z - 8) - 4) < 0.6 && z > 9) return '#e0a07a';
        return upper || bicep || forearm ? SKIN : null;
      },
    },

    sweater: { // 圓領毛衣：螺紋滾邊、麻花辮和鋸齒花紋
      size: [29, 9, 25],
      at(x, y, z) {
        const red = '#e2533c', deep = '#a8331f', cream = '#fff0cf', ax = abs(x), ay = abs(y);
        const rib = k => (k + 40) % 2 ? deep : cream; // 一條深一條淺的螺紋
        if (ax <= 7 && ay <= 3 && z <= 20 - max(0, ax - 4) * 0.6) {
          if (z <= 3) return rib(x);
          if (ay >= 3) { // 前後兩面的花紋
            const zig = abs(((x + 40) % 4) - 2);
            if (z === 11 + zig || z === 15 - zig) return cream;
            if (z === 13 && (x + 40) % 4 === 0) return cream;
            // 兩側的麻花辮
            if (ax >= 4 && ax <= 6 && (z < 9 || z > 17)) return ax === 5 + Math.round(Math.sin(z * 1.6)) ? '#ff9a78' : deep;
            if (abs(x) <= 2 && (z < 9 || z > 17) && z < 20) return abs(x) === Math.round(abs(Math.sin(z * 0.8)) * 2) ? '#ff9a78' : red;
          }
          return z % 2 ? red : '#d2452f';
        }
        // 圓領（中間是空的）
        const neck = hypot(x / 5, y / 3.6);
        if (z >= 19 && z <= 22) return neck <= 1 && neck > 0.55 ? rib(x + y) : null;
        // 兩隻垂下來的袖子
        if (seg(ax, z, 8, 17, 12.3, 4) <= 2.1 && ay <= 2 && z >= 1) {
          if (z <= 5) return rib(z);
          return z % 3 === 0 ? deep : red;
        }
        return null;
      },
    },

    coat: { // 駝色長大衣：翻領、兩排大釦子、腰帶
      size: [29, 11, 30],
      at(x, y, z) {
        const camel = '#c99452', dark = '#8d5f2c', light = '#e8bd7c', ax = abs(x), ay = abs(y);
        const half = z >= 13 ? 7 + max(0, z - 16) * 0.1 : 7 + (13 - z) * 0.3;
        const body = ax <= half && ay <= 4 && z <= 25 - max(0, ax - 5) * 0.8;
        if (body) {
          if (y >= 3) {
            const open = (z - 16) * 0.55; // 領口的 V 字
            if (z > 16 && ax < open) return ax < open - 1.4 ? '#f4efe2' : light;
            if (z > 16 && ax < open + 2.2) return z === 22 ? camel : light;
          }
          if (z >= 12 && z <= 13) return ay >= 3 && ax <= 1 && y > 0 ? '#ffd23f' : '#5a3a1c';
          if (y >= 3) {
            if (x === 0 && z <= 16) return dark;
            if (ax >= 2 && ax <= 3 && [2, 7, 15].some(at => z >= at && z <= at + 1)) return '#3a2412';
            if (z === 6 && ax >= 4 && ax <= 7) return dark; // 口袋
          }
          return z === 0 ? dark : camel;
        }
        // 立起來的領子
        if (z >= 24 && z <= 28 && ax <= 6 && ay <= 4) {
          if (y > 1 && ax < (z - 22) * 0.8) return null;
          return ay >= 3 || ax >= 4 ? light : null;
        }
        // 長袖子
        if (seg(ax, z, 9, 21, 12, 7) <= 2.3 && ay <= 3) return z <= 9 ? dark : '#b98444';
        return null;
      },
    },

    uniform: { // 學校制服：白襯衫、紅領帶、深藍百褶裙
      size: [27, 19, 30],
      at(x, y, z) {
        const ax = abs(x), white = '#f8f8fc', shade = '#cfd6e6', navy = '#2f55a8', deep = '#203c80';
        if (z <= 12) {
          const R = 11.5 - z * 0.36;
          if (hypot(x / R, y / (R * 0.72)) > 1) return null;
          const pleat = floor((atan2(y, x) / PI + 1) * 11) % 2;
          return z === 2 ? '#e5484f' : pleat ? deep : navy;
        }
        if (z <= 14) return ax <= 7 && abs(y) <= 4 ? '#1a2c5c' : null;
        // 短袖
        if (ax >= 8 && ax <= 12 && abs(y) <= 3 && z >= 18 - (ax - 8) * 0.8 && z <= 25 - (ax - 8) * 1.2) {
          return z < 19.5 - (ax - 8) * 0.8 ? navy : white;
        }
        if (z <= 26 && ax <= 7.5 && abs(y) <= 4) {
          if (y >= 3) {
            // 領帶
            const tie = z < 19 ? 2 : 1; // 領帶下面比較寬
            if (z >= 15 && z <= 23 && ax <= tie && !(z === 15 && ax === 2)) return z === 22 ? '#a81f2c' : '#e5343a';
            if (x >= 3 && x <= 5 && z >= 19 && z <= 21) return x === 4 && z === 20 ? '#2f55a8' : '#ffd23f'; // 校徽
            if (z < 22 && x === 0) return shade;
          }
          return white;
        }
        // 尖尖的領子
        if (z >= 27 && z <= 29 && ax <= 5 && abs(y) <= 4) {
          if (y > 1) return ax >= 1 && z <= 29 - max(0, 3 - ax) ? shade : z === 27 && ax === 0 ? '#e5343a' : null;
          return abs(y) > 2 || ax > 3 ? shade : null;
        }
        return null;
      },
    },

    tooth: { // 白牙齒：上面圓鼓鼓的齒冠，下面兩根牙根
      size: [25, 17, 29],
      at(x, y, z) {
        const ax = abs(x), white = '#fbfcf8', root = '#f0e2b4';
        // 齒冠
        const top = 26 + Math.round(Math.cos((ax - 6) * 0.45) * 2.4);
        if (z >= 13 && z <= top) {
          const wide = z > 22 ? 11.4 - (z - 22) ** 2 * 0.09 : z < 17 ? 9.4 + (z - 13) * 0.4 : 11.4 - max(0, 19 - z) * 0.2;
          const deep = z < 17 ? 6 + (z - 13) * 0.4 : 7.5;
          if ((ax / wide) ** 4 + (abs(y) / deep) ** 2.5 > 1) return null;
          if (y > 3 && x >= -8 && x <= -6 && z >= 19 && z <= 23) return '#bfe8ff'; // 亮光
          return z < 15 ? '#e8eee8' : white;
        }
        // 兩根往下變尖的牙根
        if (z < 13) {
          const cx = 5 + (z > 6 ? 0 : (6 - z) * 0.15) - (z < 3 ? (3 - z) * 0.5 : 0);
          return hypot(ax - cx, y * 1.1) <= 1.4 + z * 0.25 ? root : null;
        }
        return null;
      },
    },
  });
}
