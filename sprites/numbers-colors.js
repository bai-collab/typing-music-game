// 數字：透空的層架上放幾顆蘋果，一排最多五顆，只有一層，從前面或後面看數量都一樣。顏色：一桶那個顏色的油漆。
{
  const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

  NUMBERS.forEach((name, i) => {
    const count = i + 1, step = count <= 3 ? 10 : 6; // 每顆蘋果佔幾格
    const rows = Math.ceil(count / 5), wide = Math.min(count, 5) * step, tall = step + 1;
    SPRITES[name] = {
      size: [wide, step + 1, rows * tall],
      at(x, y, z) {
        const row = floor(z / tall), column = floor((x + wide / 2) / step);
        if (z % tall === 0) return abs(y) < step / 2 - 0.4 ? '#8a5736' : null;
        if ((rows - 1 - row) * 5 + column >= count) return null; // 從左上角開始放
        const X = x + wide / 2 - column * step - step / 2, Z = z % tall - step / 2;
        if (Z > step / 2 - 1 && abs(X) < 1 && abs(y) < 1) return '#2f7a3a';
        if (hypot(X, y, Z) > step / 2 - 0.3) return null;
        return (row + column) % 2 ? '#a5cf4f' : '#dc3d38'; // 紅綠相間，比較好數
      },
    };
  });

  const COLORS = {
    red: '#e02f2f', orange: '#f58220', blue: '#2f6fe0', yellow: '#f7d52e', green: '#3aa648',
    purple: '#8e44c9', white: '#ffffff', black: '#23242b', pink: '#f78fbf', brown: '#8a5230',
  };
  for (const [name, paint] of Object.entries(COLORS)) {
    SPRITES[name] = {
      size: [21, 21, 20],
      at(x, y, z) {
        const r = hypot(x, y);
        if (r > 9.8) return null;
        const drip = 15 - [2, 7, 4, 10, 3, 6, 9, 3, 5, 8, 2, 6][slice(x, y, 12)]; // 沿著桶邊流下來的油漆
        if (z > 17) return r > 8.3 ? paint : null;
        if (z >= 16) return paint;
        return r > 9 && z < drip ? (z === 1 || z === 8 ? '#8d95a5' : '#c9ced8') : r > 9 ? paint : '#c9ced8';
      },
    };
  }

  const PAINTS = ['#e02f2f', '#f58220', '#f7d52e', '#3aa648', '#2f6fe0', '#8e44c9'];
  SPRITES.color = { // 立起來的調色盤，兩面都有顏料
    size: [27, 7, 23],
    at(x, y, z) {
      const Z = z - 11;
      if (hypot(x / 13.5, Z / 11.4) > 1 || hypot(x - 6, Z + 5) < 2.6) return null;
      const spot = PAINTS.findIndex((_, i) => {
        const turn = 0.35 + i * 0.72;
        return hypot(x - Math.cos(turn) * 8.7, Z - Math.sin(turn) * 7.2) < 2.7;
      });
      if (spot >= 0 && abs(y) <= 2) return PAINTS[spot];
      return abs(y) <= 1 ? '#d9a566' : null;
    },
  };
}
