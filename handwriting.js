// 手寫字母辨認：把學生的筆畫變成一群點，和每個字母的幾種標準寫法比，看最像哪一個。
// 全部在瀏覽器裡算，不連網、不存檔。網頁用 <script src> 載入後有全域的 Handwriting；Node 測試用 import 載入也一樣。
//
// Handwriting.judge(strokes, target) → { result, best, ranking }
//   strokes：[[{x,y,t}, …], …]（一筆一個陣列，單位是螢幕上的點）；target：現在該寫的字母，大小寫寫法都算對。
//   result：'match' 寫對了、'other' 明顯是別的字母、'unclear' 看不清楚、'partial' 還沒寫完。
// Handwriting.waitFor(target) → 毫秒。'match' 之後要先等這麼久、沒有再落筆才算過（0＝立刻過）；
//   等的期間又寫了一筆，就把全部筆畫重新 judge 一次。
(() => {
  // ---------- 標準寫法 ----------
  // 座標用四線格：y 0＝第一線（高字母的頂）、1＝第二線（小字母的頂）、2＝第三線（基準線）、3＝第四線（往下的尾巴）。
  // 一種寫法裡用「;」分筆；「x,y」是一個點；「@圓心x,圓心y,半徑x,半徑y,起角,終角」是一段弧（0 度在右、90 度在下）。
  // 每個字母的第一種寫法，也拿來當淺灰色的小寫範例字（大寫的見最下面的 CAPITAL）。
  const DOT = '.2,.5 .2,.56';
  const BOWL = '@.45,1.5,.45,.5,0,-360'; // a d g q 左邊的圓肚子
  const SHAPES = {
    a: [`${BOWL};.9,1 .9,2`, `${BOWL};.9,1 .9,1.8 1.08,2`,
      '@.45,1.35,.35,.35,200,360 .8,2;.8,1.52 @.45,1.76,.38,.24,270,90 .8,1.86',
      // 一筆到底、收尾帶小尾巴
      '.85,1.2 .55,1 .2,1.15 0,1.55 .1,1.95 .45,1.95 .75,1.6 .95,1.05 .82,1.7 .92,1.98 1.2,1.85',
      '0,1.2 .35,1 .65,1.05 .7,1.45 .7,1.95 .5,1.6 .2,1.65 .05,1.9 .25,2 .55,1.9 .7,1.65 .72,1.9 .95,2',
      // 大寫 A
      '0,2 .7,0 1.4,2;.3,1.3 1.1,1.3', '0,2 .7,0;.7,0 1.4,2;.3,1.3 1.1,1.3'],
    b: ['.05,0 .05,2;@.45,1.5,.4,.5,180,540',
      '.05,0 .05,2;.05,0 @.5,.48,.4,.48,270,450 .05,.96 @.55,1.48,.45,.52,270,450 .05,2',
      '.05,0 .05,2;.05,0 @.5,.48,.4,.48,270,450 .05,.96;.05,.96 @.55,1.48,.45,.52,270,450 .05,2'],
    c: ['@.5,1.5,.46,.5,320,40', '@.85,1,.85,1,320,40',
      '.95,1.25 .85,1.05 .65,1 .35,1.15 .1,1.5 .05,1.85 .25,2 .7,1.95 1.2,1.8'], // 扁的、收尾拉長
    d: [`${BOWL};.9,0 .9,2`, `${BOWL};.9,0 .9,1.8 1.08,2`,
      '.05,0 .05,2;.05,0 .4,0 @.4,1,.85,1,270,450 .05,2'],
    e: ['.05,1.5 .95,1.5 @.5,1.5,.45,.5,360,45',
      '.9,0 .05,0 .05,2 .9,2;.05,1 .75,1',
      '.05,0 .05,2;.05,0 .9,0;.05,1 .75,1;.05,2 .9,2',
      // 斜的連筆 e：斜斜往右上繞一圈再往下收尾
      '.1,1.65 .5,1.5 .95,1.2 .95,1.03 .65,1 .3,1.2 .1,1.55 .15,1.85 .4,2 .75,2 1.15,1.85'],
    f: ['@.65,.35,.35,.35,340,180 .3,2;0,1 .68,1',
      '.05,0 .05,2;.05,0 .95,0;.05,1 .75,1', '.95,0 .05,0 .05,2;.05,1 .75,1'],
    g: [`${BOWL};.9,1 .9,2.55 @.5,2.55,.4,.42,0,155`,
      '@.42,1.33,.33,.32,0,360;.3,1.63 .15,1.85 .45,2.08 @.45,2.55,.43,.43,270,630;.68,1.1 .95,1',
      '@.85,1,.85,1,320,0 .95,1', '@.85,1,.85,1,320,0 1.7,2;1,1.05 1.7,1.05'],
    h: ['.05,0 .05,2;.05,1.42 @.47,1.42,.42,.42,180,360 .89,2',
      '.05,0 .05,2;1.2,0 1.2,2;.05,1 1.2,1',
      '.05,0 .05,2;.05,1.45 @.47,1.45,.42,.45,180,360 .89,1.82 1.1,1.96'],
    i: [`.2,1 .2,2;${DOT}`, `.2,1 .2,1.78 .42,2;${DOT}`, `.03,1 .2,1 .2,2;0,2 .42,2;${DOT}`,
      '.5,0 .5,2;.1,0 .9,0;.1,2 .9,2'],
    j: ['.6,1 .6,2.55 @.3,2.55,.3,.42,0,160;.6,.5 .6,.56', '.6,1 .6,2.7 .2,3;.6,.5 .6,.56',
      '.8,0 .8,1.5 @.4,1.5,.4,.5,0,165;.35,0 1.2,0'],
    k: ['.05,0 .05,2;.85,1 .05,1.55 .9,2', '.05,0 .05,2;.85,1 .05,1.58;.3,1.4 .9,2',
      '.05,0 .05,2;.05,1.55 @.38,1.3,.36,.3,160,450 .9,2',
      '.05,0 .05,2;1.15,0 .05,1.15 1.2,2', '.05,0 .05,2;1.15,0 .05,1.15;.42,.82 1.2,2'],
    l: ['.2,0 .2,2', '.2,0 .2,1.75 .5,2', '.2,0 .2,1.7 @.48,1.7,.28,.3,180,50',
      '.05,0 .05,2 1.15,2'],
    m: ['.05,1 .05,2;.05,1.36 @.36,1.36,.31,.36,180,360 .67,2;.67,1.36 @.98,1.36,.31,.36,180,360 1.29,2',
      '.05,1.15 .12,1.02 .2,1.3 .2,2 .35,1.35 .55,1.05 .65,1.4 .65,2 .9,1.3 1.15,1.02 1.3,1.2 1.35,1.8 1.55,1.98', // 一筆、尖拱
      '.05,1 .05,2;.05,1.36 @.43,1.36,.38,.36,180,360 .81,2;.81,1.36 @1.19,1.36,.38,.36,180,360 1.57,1.82 1.78,1.96',
      '.05,2 .05,0 .8,1.25 1.55,0 1.55,2', '.05,2 .05,0 .8,2 1.55,0 1.55,2', '0,2 .35,0 .8,1.5 1.25,0 1.6,2'],
    n: ['.05,1 .05,2;.05,1.42 @.47,1.42,.42,.42,180,360 .89,2',
      '.05,1 .05,2;.05,1.45 @.47,1.45,.42,.45,180,360 .89,1.82 1.1,1.96', '.05,2 .05,0 1.25,2 1.25,0',
      '.05,1 .15,1.4 .08,2 .25,1.55 .45,1.18 .65,1 .75,1.15 .75,1.6 .82,1.95 1,2', // 一筆：下去、沿斜線回上、尖窄的拱
      '.05,0 .05,2;.05,0 1.25,2;1.25,0 1.25,2'],
    o: ['@.5,1.5,.46,.5,270,630', '@.8,1,.8,1,270,630', '@.65,1,.65,1,270,630'],
    p: ['.05,1 .05,3;@.45,1.5,.4,.5,180,540',
      '.05,0 .05,2;.05,0 @.55,.52,.45,.52,270,450 .05,1.04'],
    q: [`${BOWL};.9,1 .9,3`,
      '.9,1.15 .65,1 .3,1.1 .15,1.4 .3,1.5 .6,1.35 .9,1.1 .65,1.6 .4,2.3 .35,2.8 .5,2.85 .65,2.4 .75,2.1 .85,2.35 1.1,2.4', // 一筆、下面打圈再勾出去
      `${BOWL};.9,1 .9,2.85 1.25,2.55`, `${BOWL};.9,1 .9,2.7 @1.12,2.7,.22,.3,180,30`,
      '@.8,1,.8,1,270,630;1.05,1.35 1.7,2.1'],
    r: ['.05,1 .05,2;.05,1.45 @.5,1.45,.45,.45,180,320',
      '.05,1.05 .18,1.45 .25,2 .2,1.65 .35,1.4 .6,1.15 .95,.95', // 下去、回上、往右上長長一撇
      '.05,0 .05,2;.05,0 @.5,.52,.45,.52,270,450 .05,1.04 1,2',
      '.05,0 .05,2;.05,0 @.5,.52,.45,.52,270,450 .05,1.04;.4,1.04 1,2'],
    s: ['@.45,1.25,.4,.25,330,90 @.45,1.75,.4,.25,270,510', '@.7,.5,.65,.5,330,90 @.7,1.5,.65,.5,270,510'],
    t: ['.35,.3 .35,2;0,1 .75,1', '.35,.3 .35,1.7 @.62,1.7,.27,.3,180,40;0,1 .75,1',
      '.6,0 .6,2;0,0 1.2,0'],
    u: ['.05,1 .05,1.58 @.45,1.58,.4,.42,180,0 .85,1;.85,1 .85,2',
      '.05,1 .05,1.55 @.47,1.55,.42,.45,180,0 .89,1', '.05,0 .05,1.3 @.65,1.3,.6,.7,180,0 1.25,0',
      // 一筆、斜斜往右上拉到頂，再下來往右勾
      '.15,1.05 .04,1.15 0,1.5 .04,1.82 .18,2 .36,1.93 .6,1.66 .74,1.35 .84,1 .72,1.28 .71,1.66 .8,1.93 .97,1.98'],
    v: ['0,1 .45,2 .9,1', '0,0 .75,2 1.5,0'],
    w: ['0,1 .35,2 .68,1.2 1.01,2 1.36,1',
      '0,1 0,1.6 @.33,1.6,.33,.4,180,0 .66,1.2 .66,1.6 @.99,1.6,.33,.4,180,0 1.32,1',
      '0,0 .45,2 .9,.6 1.35,2 1.8,0'],
    x: ['0,1 .85,2;.85,1 0,2', '0,0 1.4,2;1.4,0 0,2'],
    y: ['0,1 .46,2;.95,1 .1,3', '.05,1 .05,1.58 @.45,1.58,.4,.42,180,0 .85,1;.85,1 .85,2.55 @.45,2.55,.4,.42,0,155',
      '.05,1 .05,1.58 @.45,1.58,.4,.42,180,0 .85,1;.85,1 .85,3',
      '0,0 .65,1;1.3,0 .65,1;.65,1 .65,2', '0,0 .65,1 1.3,0;.65,1 .65,2'],
    z: ['0,1 .85,1 0,2 .85,2', '0,1.1 .2,1 1.3,1 0,2 1.35,1.95', // 寬的 z
      '0,0 1.35,0 0,2 1.35,2', '0,0 1.35,0 0,2 1.35,2;.25,1 1.1,1'],
  };

  // 分幾筆寫的字母，前幾筆常常很像別的字母（d 的圓像 c、v 的第一撇像 l）。停在這裡算「還沒寫完」，不扣錯。
  // 只用來決定不說「寫錯」，不會讓任何寫法變成「寫對」。大小寫共用。
  const OPEN = [...SHAPES.c.slice(0, 2), '@.45,1.5,.42,.48,340,20']; // 圓肚子先寫、還沒補那一豎（像 c，可能快封口了）
  const SLANT = '0,1 .35,2', VEE = `${SLANT} .7,1.1`; // v、w 的第一撇和前兩撇
  const STARTS = {
    a: OPEN, d: OPEN, e: OPEN, g: OPEN, q: OPEN,
    m: ['0,2 0,1 .4,1.6', '0,0 0,2;0,0 .8,1.6', '0,0 0,2;0,0 .8,1.6 1.6,0'],
    o: ['@.5,1.5,.46,.5,270,90'], // 左右兩半分開寫的左半邊
    z: ['0,1 .85,1 0,2'], // 三筆的 z 先寫上橫和斜線
    v: [SLANT], w: [SLANT, VEE, `${VEE} 1,2`, '0,0 .45,2 .9,.3', '0,0 .45,2 .9,.3 1.35,2'], // 後兩個是大寫比例
  };

  // 門檻。距離 0＝完全重合；字的大小算 1。
  const MATCH_MAX = 0.16; // 和目標寫法差這麼多以內才算寫對
  const NEAR = 0.028; // 偏向目標：只比最像的字母差這麼一點，仍算目標
  const OTHER_MAX = 0.125; // 要很像某個別的字母，才說它寫錯
  const CLEAR = 0.045; // 而且目標要差它這麼多
  const PART_MAX = 0.095; // 像目標寫法的一部分
  const PART_LEAD = 0.03; // 「一部分」比「整個字」像這麼多，就當作還沒寫完
  const MIN_SIZE = 18; // 整個字比這個小（螢幕上的點）就不認
  const MAX_INK = 9; // 筆畫總長超過字的大小這麼多倍＝塗鴉

  // 目標是 o 時多看一眼尾巴：a、g、q、d 寫成一筆也很像圓圈，差在繞完以後還有一截拖到圈外。
  const TAILED = 'agqd';
  const TAIL_MIN = 0.2; // 離圓圈超過字的大小這麼多才算尾巴；一般人收尾的小交叉、小突出到不了

  const POINTS = 40; // 每個字大約取幾個點
  const FINE = 20; // 粗比後最像的幾種寫法，才再細比
  const TURN = 0.11; // 筆畫方向佔的份量
  const DOT_MISSING = 0.06, DOT_EXTRA = 0.05; // 該有點卻沒有、不該有點卻有
  const SLANTS = [0, 0.18, -0.18]; // 字寫得斜斜的也認得：把筆畫往兩邊扶正一點再比，取最像的
  const WIDTHS = [1, 0.7, 0.85, 1.2, 1.4]; // 寫得寬或窄也認得：把寬度縮放一下再比
  const THIN = 0.35; // 寬不到高的這個比例（l、i 這類直直的字）就不調寬窄

  // 有些字母，寫到前幾筆就已經像它了（目標 l，寫 h 的那一豎就像；目標 u，下面那一彎寫完就像），
  // 立刻過關的話，寫錯會被放過，剩下的筆畫還會掉到下一個字母上。這些目標先等一下。
  // 清單是拿小寫寫法的「前幾筆」去試出來的，改了寫法要跟著檢查（測試會抓漏掉的）。只有大寫才會這樣的不列，免得每次都等。
  const QUICK_MS = 400; // 第一次真 iPad 試寫，兩筆之間最久 0.28 秒
  const SLOW_PASS = new Set('gilnoqtuz');
  const waitFor = target => (SLOW_PASS.has(String(target).toLowerCase()) ? QUICK_MS : 0);

  // ---------- 整理筆畫 ----------
  function parse(variant) {
    return variant.split(';').map(stroke => stroke.trim().split(' ').flatMap(token => {
      if (token[0] !== '@') return [token.split(',').map(Number)];
      const [cx, cy, rx, ry, from, to] = token.slice(1).split(',').map(Number);
      const steps = Math.ceil(Math.abs(to - from) / 10);
      return Array.from({ length: steps + 1 }, (_, i) => {
        const a = (from + (to - from) * i / steps) * Math.PI / 180;
        return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
      });
    }));
  }

  function box(strokes) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const stroke of strokes) for (const [x, y] of stroke) {
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { left, top, right, bottom, size: Math.max(right - left, bottom - top) };
  }

  const inkLength = stroke => stroke.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - stroke[i - 1][0], p[1] - stroke[i - 1][1]) : 0, 0);

  // i、j 上面那一點：很小、在其他筆畫上方、而且沒有連在一起。分開處理，因為照筆畫長度取點時它幾乎沒有份量。
  function splitDot(strokes) {
    if (strokes.length < 2) return { body: strokes, dot: false };
    const all = box(strokes).size;
    const body = strokes.filter((stroke, i) => {
      const rest = strokes.filter((_, j) => j !== i);
      const own = box([stroke]), others = box(rest);
      if (own.size > 0.25 * others.size) return true;
      if ((own.top + own.bottom) / 2 > others.top + 0.08 * others.size) return true;
      const gap = 0.035 * all;
      return rest.some(other => other.some(q => stroke.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < gap)));
    });
    return body.length && body.length < strokes.length ? { body, dot: true } : { body: strokes, dot: false };
  }

  // 一群點：整體等比例縮放到大小 1、置中；沿筆畫平均取點，每點記位置和走向（不分正反、不分筆順）。
  function cloud(strokes) {
    const { left, top, right, bottom, size } = box(strokes);
    const scale = size || 1;
    const lines = strokes.map(stroke => stroke.map(([x, y]) => [(x - (left + right) / 2) / scale, (y - (top + bottom) / 2) / scale]));
    const lengths = lines.map(inkLength), total = lengths.reduce((a, b) => a + b, 0) || 1;
    const out = [];
    lines.forEach((line, i) => {
      const length = lengths[i];
      const count = Math.max(2, Math.round(POINTS * length / total));
      const at = s => {
        for (let k = 1; k < line.length; k += 1) {
          const step = Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]);
          if (s <= step && step) return [line[k - 1][0] + (line[k][0] - line[k - 1][0]) * s / step, line[k - 1][1] + (line[k][1] - line[k - 1][1]) * s / step];
          s -= step;
        }
        return line[line.length - 1];
      };
      for (let n = 0; n < count; n += 1) {
        const s = length * n / (count - 1);
        const [x, y] = at(s);
        const [ax, ay] = at(Math.max(0, s - 0.05)), [bx, by] = at(Math.min(length, s + 0.05));
        const twice = 2 * Math.atan2(by - ay, bx - ax);
        const turn = length > 0.04 ? TURN : 0;
        out.push(x, y, turn * Math.cos(twice), turn * Math.sin(twice));
      }
    });
    return Float32Array.from(out);
  }

  function shapeOf(strokes) {
    const { body, dot } = splitDot(strokes);
    return { cloud: cloud(body), dot };
  }

  // 一筆裡先找「繞回自己走過的地方」那一圈，再看圈以外的部分離圓圈最遠多少（以字的大小為 1）。
  function tailOf(line, size) {
    const step = 0.04 * size, points = [line[0]];
    for (let i = 1; i < line.length; i += 1) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let k = 1; k <= n; k += 1) points.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    }
    const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const along = [0];
    for (let i = 1; i < points.length; i += 1) along.push(along[i - 1] + gap(points[i - 1], points[i]));
    for (let end = 0; end < points.length; end += 1) {
      for (let start = 0; start < end; start += 1) {
        if (gap(points[start], points[end]) > 0.12 * size) continue;
        const loop = points.slice(start, end + 1), around = box([loop]);
        // 要夠圓、真的繞了一圈才算：扁扁的來回塗、或只是兩點很近都不是。
        if (Math.min(around.right - around.left, around.bottom - around.top) < 0.2 * size || along[end] - along[start] < 2 * around.size) continue;
        return Math.max(0, ...[...points.slice(0, start), ...points.slice(end + 1)].map(p => Math.min(...loop.map(q => gap(p, q))))) / size;
      }
    }
    return 0; // 沒有繞成一圈
  }

  // ---------- 比對 ----------
  const nearA = new Float64Array(2000), nearB = new Float64Array(2000), worst = new Float64Array(300);

  // 兩群點差多少：兩邊各自找最近的點，平均距離，再加上「差最多的那一小部分」（抓得到多一橫、少一勾）。
  function compare(a, b, dx, dy, shift) {
    const na = a.length / 4, nb = b.length / 4;
    nearB.fill(Infinity, 0, nb);
    let sx = 0, sy = 0;
    for (let i = 0; i < na; i += 1) {
      const x = a[i * 4] + dx, y = a[i * 4 + 1] + dy, c = a[i * 4 + 2], s = a[i * 4 + 3];
      let best = Infinity, bi = 0;
      for (let j = 0; j < nb; j += 1) {
        const ex = x - b[j * 4], ey = y - b[j * 4 + 1], ec = c - b[j * 4 + 2], es = s - b[j * 4 + 3];
        const d = ex * ex + ey * ey + ec * ec + es * es;
        if (d < best) { best = d; bi = j; }
        if (d < nearB[j]) nearB[j] = d;
      }
      nearA[i] = Math.sqrt(best);
      sx += b[bi * 4] - x; sy += b[bi * 4 + 1] - y;
    }
    for (let j = 0; j < nb; j += 1) nearB[j] = Math.sqrt(nearB[j]);
    if (shift) { shift.x = sx / na; shift.y = sy / na; }
    const [meanA, tailA] = meanAndWorst(nearA, na), [meanB, tailB] = meanAndWorst(nearB, nb);
    return (meanA + meanB) / 2 + 0.3 * Math.max(tailA, tailB);
  }

  // 平均距離，和最遠的那 14% 的平均（不用整個排序，比較快）。
  function meanAndWorst(near, n) {
    const count = Math.ceil(n * 0.14);
    worst.fill(0, 0, count);
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const d = near[i];
      sum += d;
      if (d <= worst[0]) continue;
      let k = 1;
      for (; k < count && worst[k] < d; k += 1) worst[k - 1] = worst[k];
      worst[k - 1] = d;
    }
    let tail = 0;
    for (let i = 0; i < count; i += 1) tail += worst[i];
    return [sum / n, tail / count];
  }

  // 置中只看外框，多出一小截就會整個偏掉，所以再微調一次位置，取比較像的。
  function distance(a, b) {
    const shift = { x: 0, y: 0 };
    const first = compare(a, b, 0, 0, shift);
    if (first > 0.3) return first;
    const limit = v => Math.max(-0.07, Math.min(0.07, v));
    return Math.min(first, compare(a, b, limit(shift.x), limit(shift.y)));
  }

  // ---------- 事先算好每個字母 ----------
  const variants = Object.fromEntries(Object.entries(SHAPES).map(([letter, list]) => [letter, list.map(parse)]));
  const templates = Object.fromEntries(Object.entries(variants).map(([letter, list]) => [letter, list.map(strokes => {
    const parts = [];
    for (let mask = 1; mask < (1 << strokes.length) - 1; mask += 1) {
      const some = strokes.filter((_, i) => mask & (1 << i));
      // 只剩 i、j 的那一點不算「寫了一部分」。
      if (box(some).size > 0.15 * box(strokes).size) parts.push(shapeOf(some));
    }
    return { ...shapeOf(strokes), strokes: strokes.length, parts };
  })]));
  // 有些「前幾筆」本身就已經是完整的字母（例如大寫 B 只寫下半圈＝小寫 b），不能當成還沒寫完。
  for (const list of Object.values(templates)) {
    for (const shape of list) shape.parts = shape.parts.filter(piece => !list.some(full => piece.dot === full.dot && distance(piece.cloud, full.cloud) < 0.09));
  }

  const starts = Object.fromEntries(Object.entries(STARTS).map(([letter, list]) => [letter, list.map(text => shapeOf(parse(text)))]));

  const dotCost = (sample, shape) => sample.dot === shape.dot ? 0 : shape.dot ? DOT_MISSING : DOT_EXTRA;

  // ---------- 判斷 ----------
  function judge(strokes, target) {
    const lines = (strokes || []).map(stroke => (stroke || []).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map(p => [p.x, p.y]))
      .filter(stroke => stroke.length);
    const unclear = { result: 'unclear', best: null, ranking: [] };
    if (!lines.length) return unclear;
    const { size } = box(lines);
    if (size < MIN_SIZE || lines.reduce((sum, stroke) => sum + inkLength(stroke), 0) > MAX_INK * size) return unclear;

    const { left, top: upper, right, bottom } = box(lines);
    const widths = right - left > THIN * (bottom - upper) ? WIDTHS : [1];
    const made = new Map();
    const variantOf = (w, k) => {
      const key = `${w},${k}`;
      if (!made.has(key)) made.set(key, shapeOf(lines.map(stroke => stroke.map(([x, y]) => [x * w + k * y, y]))));
      return made.get(key);
    };
    const sample = variantOf(1, 0);
    // 先找最合的寬度，再試傾斜。原本寬度一定也試，所以不會比不調寬窄差。
    const closest = shape => {
      let width = 1, low = Infinity;
      for (const w of widths) {
        const d = compare(variantOf(w, 0).cloud, shape.cloud, 0, 0);
        if (d < low) { low = d; width = w; }
      }
      let best = Infinity;
      for (const w of new Set([1, width])) for (const k of SLANTS) best = Math.min(best, distance(variantOf(w, k).cloud, shape.cloud));
      return best + dotCost(sample, shape);
    };
    const wanted = String(target).toLowerCase();
    let whole = Infinity; // 和目標整個字的距離；該有的點沒寫就不算
    // 先全部粗比一次，只有接近最像的那些和目標字母才細比（扶正＋微調位置），省時間。
    const rough = Object.entries(templates).flatMap(([letter, list]) =>
      list.map(shape => ({ letter, shape, d: compare(sample.cloud, shape.cloud, 0, 0) + dotCost(sample, shape) })));
    const cut = rough.map(r => r.d).sort((a, b) => a - b)[FINE - 1];
    const byLetter = {};
    for (const { letter, shape, d } of rough) {
      const one = letter === wanted || d <= cut ? closest(shape) : d;
      byLetter[letter] = Math.min(byLetter[letter] ?? Infinity, one);
      if (letter === wanted && !(shape.dot && !sample.dot)) whole = Math.min(whole, one);
    }
    const scores = Object.entries(byLetter).map(([letter, d]) => ({ letter, d })).sort((a, b) => a.d - b.d);

    let part = Infinity; // 和目標某種寫法「前幾筆」的距離
    for (const shape of templates[wanted] ?? []) {
      if (lines.length >= shape.strokes) continue;
      for (const piece of shape.parts) part = Math.min(part, closest(piece));
    }

    let near = part; // 像不像剛起頭（含上面的 STARTS）
    for (const shape of starts[wanted] ?? []) near = Math.min(near, closest(shape));

    const top = scores[0];
    const ranking = scores.slice(0, 3).map(({ letter, d }) => ({ letter, score: Math.round(Math.max(0, 1 - d / 0.3) * 100) / 100 }));
    const answer = (result, best = top.letter) => ({ result, best, ranking });
    const tailed = wanted === 'o' && lines.length === 1 && [...TAILED].some(letter => byLetter[letter] < whole) && tailOf(lines[0], size) > TAIL_MIN;
    // 一筆 u 往右上拉長以後和斜的 a 很像：比較像 a（上面封口）就不算 u。
    const closed = wanted === 'u' && byLetter.a < whole;
    // 畫面字型的大寫 I 就是一條直線：一豎就算對，上下兩橫可寫可不寫。
    if (target === 'I' && lines.length === 1 && byLetter.l <= MATCH_MAX) return answer('match', wanted);
    if (whole <= MATCH_MAX && whole <= top.d + NEAR && !(part + PART_LEAD < whole) && !tailed && !closed) return answer('match', wanted);
    if (near <= PART_MAX && near <= top.d + NEAR) return answer('partial');
    // 目標（整個字或寫到一半）也差不多像時，不能說寫錯。
    if (top.letter !== wanted && top.d <= OTHER_MAX && Math.min(whole, near) - top.d > CLEAR) return answer('other');
    return answer('unclear');
  }

  // 範例字（四線格座標），和每個字母的全部標準寫法（測試用）。
  // 大寫的範例字是各字母清單裡的第幾種寫法（清單順序動了，這裡要跟著改）。
  const CAPITAL = { a: 5, b: 1, c: 1, d: 2, e: 2, f: 1, g: 3, h: 1, i: 3, j: 2, k: 3, l: 3, m: 3, n: 4, o: 1, p: 1, q: 4, r: 2, s: 1, t: 2, u: 2, v: 1, w: 2, x: 1, y: 3, z: 2 };
  const toPoints = strokes => strokes.map(stroke => stroke.map(([x, y]) => ({ x, y })));
  const example = letter => {
    const lower = String(letter).toLowerCase();
    return toPoints(variants[lower]?.[String(letter) === lower ? 0 : CAPITAL[lower]] ?? []);
  };
  const writings = letter => (variants[letter] ?? []).map(toPoints);

  globalThis.Handwriting = { judge, waitFor, example, writings };
})();
