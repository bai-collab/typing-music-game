// 時間：分鐘、月份、星期和星期一到星期日。
{
  // 分鐘：藍色碼錶，長長的紅色分針走過一段黃色扇形
  const along = (x, z, turn) => [x * Math.sin(turn) + z * Math.cos(turn), x * Math.cos(turn) - z * Math.sin(turn)]; // [順著針的距離, 偏離針多遠]

  SPRITES.minute = {
    swing: true,
    size: [27, 7, 30],
    at(x, y, z) {
      const Z = z - 12.5, r = hypot(x, Z);
      if (r <= 12.5) {
        if (abs(y) > 3) return null;
        if (r > 10.4) return '#2f7fe0';
        if (y < 2) return '#1f5aa8';
        const [hour, hourSide] = along(x, Z, -PI / 3), [minute, minuteSide] = along(x, Z, PI * 2 / 3);
        if (y === 3) {
          if (r < 1.8) return '#2b2e3a';
          if (minute >= 0 && minute <= 10.2 && abs(minuteSide) <= 1.4) return '#e8231f';
          return hour >= 0 && hour <= 5 && abs(hourSide) <= 0.8 ? '#2b2e3a' : null;
        }
        const turn = atan2(x, Z); // 從十二點順時針轉了多少
        if (r > 8.4 && abs(((turn / PI * 6 + 12.5) % 1) - 0.5) * PI / 6 * r < 0.7) return '#2b2e3a';
        return turn >= 0 && turn <= PI * 2 / 3 ? '#ffd23f' : '#fffdf2';
      }
      // 上面的按鈕和兩邊的小按鈕
      if (abs(y) > 1) return null;
      if (abs(x) <= 1.5 && z >= 25 && z <= 26) return '#8d95a5';
      if (abs(x) <= 3.5 && z >= 27) return '#e8ecf2';
      return hypot(abs(x) - 9.5, Z - 9.5) <= 1.8 ? '#c9ced8' : null;
    },
  };

  // 月份：掛著的月曆，一整頁 31 天
  SPRITES.month = {
    swing: true,
    size: [29, 3, 30],
    at(x, y, z) {
      const X = x + 14;
      if (z >= 26) {
        // 兩個掛環和掛繩
        const ring = hypot(abs(x) - 8, z - 26.5);
        if (y >= 0 && ring >= 1.2 && ring <= 2.6) return '#c9ced8';
        return y === 0 && abs(z - (29.2 - abs(x) * 0.28)) < 0.6 && abs(x) <= 8 ? '#d9b36a' : null;
      }
      if (y < 1) return z >= 21 ? '#c23a32' : '#d5d0c2';
      if (z >= 21) return z >= 23 && z <= 24 && abs(x) <= 6 ? '#ffffff' : '#e5483f';
      // 七欄五排的日期格
      const column = floor((X - 1) / 4), row = floor((19 - z) / 4), day = row * 7 + column - 1;
      const inside = X >= 1 && X <= 27 && (X - 1) % 4 < 3 && z <= 19 && (19 - z) % 4 < 3;
      if (!inside || day < 1 || day > 31) return '#fffdf2';
      return column === 0 || column === 6 ? '#e5574d' : '#4a78c0';
    },
  };

  // 一週七格：星期一在最左邊、星期日在最右邊，六日用橘色。每格寬 2、空 2，才數得出來
  // raised 是要升高的格子；bracket 是上方框住那幾格的黃線；flag 是插小旗的格子
  const week = ({ raised = [], lit = raised, bracket, flag }) => ({
    swing: true,
    size: [30, 5, 29],
    at(x, y, z) {
      const X = floor(x + 15);
      if (z < 2) return X <= 27 && abs(y) <= 1 ? '#e8ecf2' : null;
      const i = floor((X - 1) / 4), inBox = i >= 0 && i < 7 && (X - 1) % 4 < 2;
      const top = raised.includes(i) ? 19 : 11;
      if (inBox && z <= top && abs(y) <= 1) {
        const weekend = i >= 5;
        if (!lit.includes(i)) return weekend ? '#8f6446' : '#46678a';
        if (z >= top - 1) return weekend ? '#ffe3a8' : '#c4ecff';
        return weekend ? '#ff8c1f' : '#2fb0ff';
      }
      if (abs(y) >= 1) return null;
      if (bracket) {
        const [first, last] = bracket, left = 1 + first * 4, right = 2 + last * 4;
        const height = raised.length ? 23 : 16;
        if (X >= left && X <= right && (z === height || z === height + 1 || (X <= left + 1 || X >= right - 1) && z >= height - 2 && z < height)) return '#ffe14d';
      }
      if (flag !== undefined) {
        const pole = 1 + flag * 4;
        if (X === pole && z > top) return '#e8ecf2';
        // 往右飄的三角旗
        if (X > pole && abs(z - 25) <= (pole + 5 - X) * 0.9) return '#ff3b30';
      }
      return null;
    },
  });

  SPRITES.week = week({ lit: [0, 1, 2, 3, 4, 5, 6], bracket: [0, 6] });
  SPRITES.weekend = week({ raised: [5, 6], bracket: [5, 6] });
  ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((name, i) => {
    SPRITES[name] = week({ raised: [i], flag: i });
  });
}
