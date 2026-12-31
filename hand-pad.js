// 手寫寫字格（觸控裝置的「自己練習」和打大魔王）。辨認在 handwriting.js，這裡只管畫筆跡、什麼時候下判斷、手掌和觸控筆。
// 寫對或寫錯都送出和觸控鍵盤一樣的按鍵，聲音、對戰、圖鑑和存檔全部沿用打字的程式。筆跡只留在記憶體，不存檔、不上傳。
//
// createHandPad({ now, send, changed, unclear })
//   now()：{ word 現在的單字物件, index 打對幾個字母, ready 現在能不能收筆畫, secret 要不要藏住該寫哪個字母（黑霧） }
//   send(key)：按一下觸控鍵盤的那個鍵；changed(open)：換了輸入方式（手寫／鍵盤），open 是換完要不要打開；unclear()：看不清楚（不算錯）。
function createHandPad({ now, send, changed, unclear }) {
  const WAIT_MS = 800;        // 不像目標時，停筆這麼久沒再寫才下判斷
  const CAPITAL_MS = 400;     // 大寫筆畫多，像了也先等一下
  const SWAP_MS = 1000;       // 寫到一半單字換掉後，這段時間不收筆畫：手還會照習慣把舊字母補完
  const PALM_MS = 700;        // 筆離開這麼久以內，手指碰到「救人」當成手掌
  const PEN_ONLY_MS = 10000;  // 用過觸控筆以後這段時間不認手指，免得手掌亂畫
  const SYMBOLS = { ' ': '空白鍵', "'": "'", '-': '-', '/': '/' }; // 單字裡不是字母的，用點的
  // 寫法還沒寫完就可能先過關的字母（o 的右半邊、u 的右豎、w 和 M 的最後一筆、大寫 I 的兩橫）。
  const TRAILING = /^[mouwMOUWI]$/; // 小寫 m：有人寫成大寫的四筆
  const find = id => document.getElementById(id);
  const area = find('hand-pad'), board = find('hand-board'), canvas = find('hand-canvas'), pen = canvas.getContext('2d');
  const symbols = find('hand-symbols'), hint = find('hand-hint'), toggle = find('hand-toggle'), side = find('hand-side');
  const gradeControl = document.querySelector('.grade-control');

  let hand = false;              // 現在選的是不是手寫
  let strokes = [], current = null, activeId = null, activeType = '', inkType = '';
  let verdict = null, timer, flashTimer, quietTimer, penAt = -Infinity;
  let seen = {}, fails = 0;      // 上次看到的單字和位置；這個字母沒寫成幾次
  let width = 0, height = 0;
  let last = null;               // 剛過關的字母和它的筆畫
  let spare = 0;                 // 格子裡前幾筆也可能是上一個字母剩下的
  let doubt = false;             // 字母分界不確定：這時判錯不扣
  let busy = false, quietUntil = 0; // 換單字時格子裡有沒有寫到一半的；到什麼時候以前不收筆畫
  let fresh = false;             // 打大魔王剛換單字、還沒寫對過：第一次寫錯不算

  const letter = (offset = 0) => { const { word, index } = now(); return word?.target[index + offset] ?? ''; };
  const isLetter = text => /^[a-z]$/i.test(text);
  const ready = () => !area.hidden && now().ready && isLetter(letter());
  const like = (lines, target) => Handwriting.judge(lines, target).result;
  const fits = (lines, target) => ['match', 'partial'].includes(like(lines, target));
  const forget = () => { last = null; spare = 0; doubt = false; };
  const again = () => (now().secret ? '' : ` ${letter()}`); // 「請再寫一次」後面要不要寫出字母
  const say = text => { if (hint.textContent !== text) hint.textContent = text; };
  const idle = () => {
    const next = letter();
    say(!next ? '' : !isLetter(next) ? `點按鈕：${SYMBOLS[next]}` : now().secret ? '看圖和中文，寫下一個字母' : `在格子裡寫 ${next}`);
  };

  // ---------- 畫面 ----------
  const rowY = row => height * (0.12 + row * 0.25); // 四線格的第 0～3 條線

  function line(points, color, size) {
    pen.strokeStyle = pen.fillStyle = color;
    pen.lineWidth = size;
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    if (points.length === 1) {
      pen.arc(points[0].x, points[0].y, size / 2, 0, Math.PI * 2);
      pen.fill();
      return;
    }
    points.forEach((p, i) => (i ? pen.lineTo(p.x, p.y) : pen.moveTo(p.x, p.y)));
    pen.stroke();
  }

  // 同一個字母兩次沒寫成，畫淺灰範例字讓人照著描。
  function example() {
    if (fails < 2 || !isLetter(letter()) || now().secret) return [];
    const shape = Handwriting.example(letter()), xs = shape.flat().map(p => p.x);
    const unit = height * 0.25, middle = (Math.min(...xs) + Math.max(...xs)) / 2;
    return shape.map(stroke => stroke.map(p => ({ x: width / 2 + (p.x - middle) * unit, y: rowY(p.y) })));
  }

  function draw() {
    pen.clearRect(0, 0, width, height);
    for (let row = 0; row < 4; row += 1) {
      pen.setLineDash(row === 2 ? [] : [8, 8]);
      line([{ x: 14, y: rowY(row) }, { x: width - 14, y: rowY(row) }], row === 2 ? '#8aa7a4' : '#44676a', row === 2 ? 3 : 2);
    }
    pen.setLineDash([]);
    for (const stroke of example()) line(stroke, '#eaf5f238', 16);
    for (const stroke of strokes) line(stroke, '#c9f36b', 9);
    if (current) line(current, '#c9f36b', 9);
  }

  // 寫字格高度：把螢幕剩下的高度用掉，最少 230、最多 440。窄畫面時按鈕排在下面，要留位置給它。
  function fit() {
    if (area.hidden || !area.offsetHeight) return; // 選模式、等待和結束卡片時整格藏起來，量不到
    const top = board.getBoundingClientRect().top + window.scrollY;
    const below = getComputedStyle(area).flexDirection === 'column' ? side.offsetHeight + 12 : 0;
    const least = document.body.classList.contains('boss-playing') ? 190 : 230; // 打大魔王上面東西多，矮一點
    const tall = `${Math.floor(Math.max(least, Math.min(440, window.innerHeight - top - 10 - below)))}px`;
    if (board.style.height !== tall) board.style.height = tall;
    const ratio = window.devicePixelRatio || 1;
    // 寫字格大小明顯變了（轉螢幕、分割畫面），寫到一半的筆跡位置就不對了：清掉，不扣。
    // 上面的提示多一兩行字只差幾點，不清，免得寫到一半的字不見。
    if (width && Math.max(Math.abs(canvas.clientWidth - width), Math.abs(canvas.clientHeight - height)) > 24) { clear(); forget(); idle(); }
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    draw();
  }

  // ---------- 判斷 ----------
  // 丟掉筆跡和還沒下的判斷。
  function clear() {
    clearTimeout(timer);
    strokes = [];
    current = null;
    activeId = null;
    verdict = null;
    spare = 0;
  }

  // 單字或寫到第幾個字母變了（不管是手寫、鍵盤還是換年級），格子跟著換。
  function sync(force) {
    const { word, index } = now();
    if (!force && word === seen.word && index === seen.index) return;
    if (word === seen.word && index > seen.index) fresh = false; // 寫對（或打對）一個字母了
    seen = { word, index };
    fails = 0;
    busy = Boolean(strokes.length || current);
    clear();
    symbols.hidden = !letter() || isLetter(letter());
    for (const key of symbols.children) key.hidden = key.dataset.sym !== letter(); // 只放現在要點的那一個，免得誤碰
    idle();
    if (!area.hidden) draw();
  }

  // 寫對了：先清格子（下一個字母可以馬上寫），閃一下綠邊，再按鍵。
  function pass() {
    // 中斷的筆畫重新等判斷時也會走到這裡：現在不能收（打大魔王正要換回原本的字），就不要閃綠邊又沒算到。
    if (!ready()) { clear(); draw(); return; }
    const key = letter().toLowerCase();
    const passed = { letter: letter(), strokes };
    const carry = spare > 0 && strokes.length === spare; // 只靠不確定的筆畫就過了：下一個字母也先不扣
    clear();
    last = passed;
    doubt = carry;
    board.classList.add('good');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => board.classList.remove('good'), 250);
    send(key);
    draw();
  }

  // 提筆以後要等多久才下判斷。像目標的通常立刻過；有些字母要稍等，免得後面還有筆畫。
  function arm() {
    const target = letter();
    const wait = verdict.result !== 'match' ? WAIT_MS
      : target === target.toLowerCase() ? Handwriting.waitFor(target) : CAPITAL_MS;
    if (!wait) return pass();
    timer = setTimeout(settle, wait);
  }

  // 兩筆寫的 u：右邊那一豎從第一筆收尾的地方寫下去，單獨看卻像 r、n、l 的開頭。這樣接著寫、合起來仍像 u，就還是 u。
  function rightStem(before, stroke) {
    if (letter().toLowerCase() !== 'u') return false;
    const all = before.flat(), xs = all.map(p => p.x), ys = all.map(p => p.y);
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const end = all.at(-1);
    return Math.hypot(stroke[0].x - end.x, stroke[0].y - end.y) < 0.25 * size && Handwriting.judge([...before, stroke], letter()).result === 'match';
  }

  // 剛過關的字母還有筆畫沒寫完（兩筆的 u 停比較久）：新的一筆接在它停筆的地方（大寫 I 是直線的頭尾），合起來仍像它。
  // 回傳 'drop'＝安靜丟掉、'spare'＝也可能是現在這個字母的開頭。
  function leftover(stroke) {
    if (strokes.length !== spare || !last || !TRAILING.test(last.letter)) return '';
    if (spare && fits([...strokes, stroke], letter())) return ''; // 接得上格子裡寫到一半的字母，就是它的
    const first = last.strokes[0], spots = last.letter === 'I' ? [first[0], first.at(-1)] : [last.strokes.at(-1).at(-1)];
    const reach = height * 0.09; // 大約三分之一個格線間距
    if (!spots.some(p => stroke.some(q => Math.hypot(p.x - q.x, p.y - q.y) < reach)) || !fits([...last.strokes, stroke], last.letter)) return '';
    last.strokes.push(stroke);
    return fits([stroke], letter()) ? 'spare' : 'drop';
  }

  // 接著寫下一個字母（ball、too）時，新的這一筆進來後，前幾筆該算給現在這個字母。回傳 0 表示還分不開。
  function split(stroke) {
    const next = letter(1);
    if (!strokes.length || !isLetter(next)) return 0;
    // 前幾筆就像現在的字母，剩下的加上這一筆剛好是下一個字母（i 的豎、g 的圓先前被併進前一個字母）。
    for (let cut = strokes.length - 1; cut > 0; cut -= 1) {
      const head = strokes.slice(0, cut);
      if (!rightStem(head, strokes[cut]) && like(head, letter()) === 'match' && like([...strokes.slice(cut), stroke], next) === 'match') return cut;
    }
    // 已經像了、正在等：這一筆單獨看就像下一個字母。
    return verdict?.result === 'match' && !rightStem(strokes, stroke) && fits([stroke], next) ? strokes.length : 0;
  }

  function judge() {
    verdict = Handwriting.judge(strokes, letter());
    arm();
  }

  function settle() {
    if (!ready()) { clear(); draw(); return; }
    const { result, best } = verdict;
    if (result === 'match') return pass();
    // i、j 先點那一點，也是還沒寫完。
    const dot = strokes.length === 1 && /^[ij]$/.test(letter()) && strokes[0].every(p => Math.hypot(p.x - strokes[0][0].x, p.y - strokes[0][0].y) < 18);
    if (result === 'partial' || dot) return say('還沒寫完嗎？接著寫，或按擦掉重寫'); // 不算錯，筆跡留著
    clear();
    if (doubt) { forget(); say(`請再寫一次${again()}`); draw(); return; } // 分不清是誰的筆畫：丟掉就好，不扣、不算一次
    // 單字突然換掉，可能還在寫舊的字母：不送按鍵、不扣、不算一次
    if (result === 'other' && fresh) { fresh = false; say(`換字了，請再寫一次${again()}`); draw(); return; }
    fails += 1;
    if (result === 'other') send(best); // 和按錯鍵一樣
    else unclear();
    say(result === 'other' ? `看起來像 ${best}，再寫一次` : '看不清楚，再寫一次，寫大一點');
    draw();
  }

  // ---------- 筆和手指 ----------
  const point = event => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, t: event.timeStamp };
  };

  canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    const type = event.pointerType;
    if (type === 'mouse' && event.button !== 0) return;
    if (type === 'pen') penAt = performance.now();
    else if (type === 'touch' && performance.now() - penAt < PEN_ONLY_MS) return;
    if (activeId !== null) {
      // 多指只收第一指。例外：手掌先碰到、筆才落下；同一種指標又來一個「第一點」（上一筆的放開通知漏掉了）。
      if (!(event.isPrimary && type === activeType) && !(type === 'pen' && activeType === 'touch')) return;
      current = null;
      activeId = null;
    }
    if (!ready() || performance.now() < quietUntil) return;
    // 之前手指畫的可能是手掌（已經像目標的除外）。
    if (type === 'pen' && inkType === 'touch' && verdict?.result !== 'match') {
      strokes = [];
      verdict = null;
      if (spare) doubt = false; // 不確定的筆畫也一起丟了
      spare = 0;
    }
    clearTimeout(timer);
    activeId = event.pointerId;
    activeType = type;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* 有些瀏覽器不支援，照樣能寫 */ }
    current = [point(event)];
    idle();
    draw();
  });

  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== activeId) return;
    event.preventDefault();
    if (activeType === 'pen') penAt = performance.now();
    const events = event.getCoalescedEvents?.() ?? [];
    for (const item of events.length ? events : [event]) current.push(point(item));
    line(current.slice(-events.length - 2), '#c9f36b', 9);
  });

  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== activeId) return;
    const stroke = current;
    current = null;
    activeId = null;
    inkType = activeType;
    if (activeType === 'pen') penAt = performance.now();
    if (!ready()) { clear(); draw(); return; }
    const extra = leftover(stroke);
    if (extra === 'drop') { draw(); if (verdict) arm(); return; }
    if (extra) { spare += 1; doubt = true; }
    const cut = split(stroke);
    if (cut) { // 前一個字母過關，多出來的筆畫和這一筆歸下一個字母
      const rest = strokes.splice(cut);
      pass();
      if (!ready()) return;
      strokes = rest;
    }
    strokes.push(stroke);
    // 前面那幾筆原來是上一個字母剩下的：拿掉，後面的剛好是現在這個字母。
    const skip = spare || (doubt ? 1 : 0);
    if (skip && strokes.length > skip && !fits(strokes, letter()) && fits(strokes.slice(skip), letter())) {
      strokes.splice(0, skip);
      spare = 0;
      doubt = false;
    }
    draw();
    judge();
  });

  canvas.addEventListener('pointercancel', event => {
    if (event.pointerId !== activeId) return;
    current = null; // 被系統中斷的那一筆不算
    activeId = null;
    draw();
    if (verdict) arm();
  });

  // 寫字格裡不捲動、不放大、不選字、不跳選單；格子以外照常。
  for (const type of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu', 'selectstart']) {
    board.addEventListener(type, event => event.preventDefault(), { passive: false });
  }

  // ---------- 按鈕 ----------
  // 符號按鈕：手指一碰就按（和觸控鍵盤一樣）。
  function onPress(button, press) {
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      if (event.button === 0) press();
    });
    button.addEventListener('click', event => { if (event.detail === 0) press(); }); // 輔助工具的點擊
  }

  // 打大魔王的「救人」：和觸控鍵盤的 Enter 一樣。自己要換字的，先擦掉寫到一半的，換了字馬上就能寫。
  // 放開才算，而且剛用過筆時不認手指：右手拿筆寫字，手掌常靠在這顆按鈕上。
  let helpType = '';
  find('hand-help').addEventListener('pointerdown', event => { helpType = event.pointerType; });
  find('hand-help').addEventListener('click', event => {
    event.currentTarget.blur();
    if (event.detail && helpType === 'touch' && (activeType === 'pen' && activeId !== null || performance.now() - penAt < PALM_MS)) return;
    if (document.body.classList.contains('boss-can-help')) { clear(); draw(); }
    send('Enter');
  });

  symbols.append(...Object.entries(SYMBOLS).map(([key, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'touch-key';
    button.dataset.sym = key;
    button.textContent = label;
    onPress(button, () => { if (now().ready) send(key); });
    return button;
  }));

  find('hand-erase').addEventListener('click', event => {
    event.currentTarget.blur();
    if (strokes.length && verdict?.result === 'partial') fails += 1; // 寫不完整就重來，也算一次沒寫成（出範例字用）
    clear();
    forget();
    idle();
    draw();
  });

  function setHand(on, open = true) {
    hand = on;
    clear();
    forget();
    toggle.textContent = on ? '改用鍵盤' : '改用手寫';
    changed(open);
  }
  toggle.addEventListener('click', () => { toggle.blur(); setHand(!hand); });

  // 換鍵盤的按鈕放在不用捲動就按得到的地方：寫字格開著放格子旁邊；收起來放回年級選單左邊。
  // 用觸控鍵盤打大魔王時，年級那一列收掉了，改放在單字下面那行的右邊。
  function place() {
    if (!area.hidden) { if (toggle.parentNode !== side) side.append(toggle); return; }
    const classes = document.body.classList;
    const next = classes.contains('boss-playing') && classes.contains('touch-on') ? find('word-status') : gradeControl;
    if (toggle.nextElementSibling !== next) next.before(toggle);
  }
  new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // 圖鑑、房間、結束視窗打開時，寫到一半的不算。
  new MutationObserver(() => { clear(); forget(); if (!area.hidden) draw(); })
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  // 上面的內容變高變矮、轉螢幕時，寫字格跟著調整。
  const resized = new ResizeObserver(fit);
  for (const element of [document.querySelector('.page-header'), find('vocabulary-panel')]) resized.observe(element);
  window.addEventListener('resize', fit);

  return {
    active: () => hand,
    enable() { toggle.hidden = false; },
    // 打大魔王換單字（on），或重新開始出題（false）。
    swapped(on = true) {
      forget(); // 上一個字留下的筆畫不能算到新的字
      fresh = on;
      const quiet = on && (busy || performance.now() < quietUntil); // 這段時間又換一次，就重新算
      quietUntil = quiet ? performance.now() + SWAP_MS : 0;
      clearTimeout(quietTimer);
      board.classList.toggle('wait', quiet);
      if (!area.hidden) idle();
      if (!quiet) return;
      say('換字了，等一下');
      quietTimer = setTimeout(() => { board.classList.remove('wait'); idle(); }, SWAP_MS);
    },
    show(on) {
      if (area.hidden === !on) return;
      area.hidden = !on;
      place();
      clear();
      forget();
      width = 0; // 重新打開不算「大小變了」
      if (!on) return;
      sync(true);
      fit();
    },
    sync: () => sync(false),
    reset: () => sync(true),
  };
}
