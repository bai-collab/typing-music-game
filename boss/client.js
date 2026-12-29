// 打大魔王的學生畫面。只有教師電腦的服務會把它加進首頁；game.js 透過接點呼叫這裡。
// 這裡只拿得到五碼座號，拿不到生日。
window.createBoss = game => {
  const find = id => document.getElementById(id);
  const gradeSelect = find('grade-select'), arenaBox = find('battle'), wordStatus = find('word-status');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RETRY_MS = 2000, RESULT_MS = 4500;

  let mode = 'off';  // off 單人練習、choice 剛登入還沒選、joined 已加入大魔王
  let seat = '', token = '', conn = '', stream = null, config = null;
  let state = null, phase = '', round = 0; // 服務最後送來的狀態
  let counts = null;                       // 這一場自己打的累計數字，送給服務的就是它
  let temp = null;                         // 正在打的防禦或救援單字
  let aimSeen = 0, aimEnd = 0, answered = 0, lastShown = 0, notice = null;
  let heardAt = 0, retryAt = 0, joining = false, bufferUntil = 0, combo = 0;
  let timers = [], view = null, effects = null;

  // ---------- 畫面元件 ----------
  const make = (html, place, parent) => {
    const holder = document.createElement('template');
    holder.innerHTML = html.trim();
    const element = holder.content.firstChild;
    parent.insertBefore(element, place);
    return element;
  };
  const panel = find('vocabulary-panel');
  const botOptions = max => Array.from({ length: max + 1 }, (_, n) => `<option value="${n}">${n} 個</option>`).join('');
  make(`<div id="boss-choice" class="boss-card" hidden>
    <p class="boss-title">要和全班一起打大魔王嗎？</p>
    <div class="boss-buttons"><button id="boss-join" type="button" class="sound-button boss-main">加入大魔王</button>
      <button id="boss-solo" type="button" class="sound-button">自己練習</button></div>
    <p id="boss-choice-note" role="status"></p>
  </div>`, arenaBox, panel);
  make(`<div id="boss-lobby" class="boss-card" hidden>
    <p id="boss-lobby-title" class="boss-title"></p>
    <p id="boss-broken" role="status" hidden>剛才那一場中斷了，不算輸。可能是老師的電腦重開過，或是斷線太久。等大家進來，再重新開始。</p>
    <p id="boss-who"></p>
    <ul class="boss-how">
      <li>照著英文單字打，打對一個字母，魔王就扣血。5 分鐘內打倒牠，全班就贏。</li>
      <li>畫面變<b class="red">紅色</b>：魔王瞄準你了，快打完換上來的短字。</li>
      <li>畫面變<b class="yellow">黃色</b>：同學被瞄準了，按 <b>Enter</b> 再打完短字，就能幫忙救他。要好幾個人一起打完才救得到，還差幾個人，畫面會寫。</li>
      <li>沒擋下來，被瞄準的人少 1 顆<b class="red">愛心</b>。試玩版最少會留 1 顆。</li>
    </ul>
    <p>要換年級，用右上角的「年級」；開打後就不能換。</p>
    <div class="boss-settings"><b>試玩設定</b>
      <label>假同學人數 <select id="boss-bots"></select></label>
      <label>假同學打字速度 <select id="boss-bot-speed">
        <option value="slow">慢（每秒 0.5 個字母）</option><option value="normal" selected>普通（每秒 1 個字母）</option><option value="fast">快（每秒 2 個字母）</option>
      </select></label></div>
    <div class="boss-buttons"><button id="boss-start" type="button" class="sound-button boss-main">開始</button>
      <button id="boss-lobby-solo" type="button" class="sound-button">改成自己練習</button></div>
  </div>`, arenaBox, panel);
  make(`<div id="boss-over" class="boss-card" hidden>
    <p id="boss-over-title" class="boss-title" role="status"></p>
    <p id="boss-over-text"></p>
    <p id="boss-over-speed"></p>
    <div class="boss-buttons"><button id="boss-again" type="button" class="sound-button boss-main">再打一場</button>
      <button id="boss-over-solo" type="button" class="sound-button">改成自己練習</button></div>
  </div>`, arenaBox, panel);
  make(`<div id="boss-note" hidden><span id="boss-note-text" role="status"></span> <button id="boss-back" type="button" class="sound-button">回去打大魔王</button></div>`, arenaBox, panel);
  make(`<div id="boss-top" hidden>
    <b id="boss-me"></b><span>魔王血量</span>
    <div class="boss-track"><div id="boss-bar"></div></div>
    <b id="boss-hp-text"></b><span id="boss-time"></span>
  </div>`, arenaBox, panel);
  const wordBox = arenaBox.querySelector('.battle-word');
  make(`<div id="boss-alert" role="status" hidden><p id="boss-alert-main"></p><p id="boss-alert-sub"></p></div>`, wordBox.firstChild, wordBox);
  make(`<div class="fighter boss-fighter">
    <p id="boss-mood"></p><canvas id="boss-sprite" class="word-sprite" role="img" aria-label="大魔王"></canvas>
  </div>`, find('battle-fx'), arenaBox);
  make(`<p id="boss-speed"></p>`, null, arenaBox);
  make(`<p id="boss-trial" hidden><button id="boss-aimme" type="button" class="sound-button">讓魔王下一次瞄準我</button> <span id="boss-trial-note">試玩專用</span></p>`,
    wordStatus.nextSibling, panel);
  make(`<div id="boss-net" role="status" hidden>正在重新連線…</div>`, null, document.body);

  const show = (id, on) => { find(id).hidden = !on; };
  const press = (id, action) => find(id).addEventListener('click', event => {
    event.currentTarget.blur(); // 把焦點還給遊戲，免得打字時的 Enter 按到按鈕
    action();
  });

  // ---------- 和服務講話 ----------
  async function api(name, body) {
    const response = await fetch(`api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(3000) });
    return response.json();
  }
  const tell = (name, body) => api(name, body).catch(() => {}); // 失敗時靠下一次狀態更新畫面

  async function join() {
    if (joining) return;
    joining = true;
    const first = mode === 'choice';
    try {
      const reply = await api('join', { seat, token, grade: gradeSelect.value });
      if (mode === 'off') return;
      if (!reply.ok) {
        const why = reply.reason === 'busy' ? '這個座號已經在另一台電腦上了。關掉那一台，等 10 秒再試。' : '人數滿了，進不去。';
        if (first) find('boss-choice-note').textContent = why;
        else drop(why);
        return;
      }
      conn = reply.conn;
      config = reply.config;
      if (first) begin();
      listen();
      apply(reply.state);
    } catch {
      if (first) find('boss-choice-note').textContent = '連不上老師的電腦。可以再按一次，或先自己練習。';
    } finally {
      joining = false;
    }
  }

  function begin() {
    mode = 'joined';
    heardAt = Date.now();
    find('boss-bots').innerHTML = botOptions(config.BOTS_MAX);
    find('boss-bots').value = config.BOTS_DEFAULT;
    timers = [setInterval(watch, 100), setInterval(send, config.REPORT_MS)];
  }

  function listen() {
    stream?.close();
    const source = new EventSource(`api/events?conn=${conn}`);
    stream = source;
    source.onmessage = event => {
      if (source !== stream) return;
      const data = JSON.parse(event.data);
      if (data.state) apply(data.state);
      else if (data.gone) drop('這個座號換到另一台電腦了，這台改成自己練習。');
      else if (data.unknown) { source.close(); join(); } // 服務重開過，重新進場
    };
  }

  // 每 0.5 秒送一次累計進度；重送、晚到都沒關係。
  function send() {
    if (mode !== 'joined' || phase !== 'playing') return;
    counts.seq += 1;
    api('report', { conn, round, ...counts }).then(reply => {
      if (reply.reason === 'unknown') join();
    }).catch(() => {});
  }

  // ---------- 狀態變化 ----------
  function apply(next) {
    heardAt = Date.now();
    show('boss-net', false);
    const entering = next.phase !== phase || next.round !== round;
    const from = phase;
    state = next;
    if (entering) {
      phase = next.phase;
      round = next.round;
      enter(from);
    }
    if (phase === 'playing') applyAim();
    render();
  }

  function enter(from) {
    const { me } = state;
    releaseTemp();
    window.scrollTo(0, 0); // 每次換畫面都回到最上面，按鈕才看得到
    document.body.classList.toggle('boss-playing', phase === 'playing');
    game.lockControls(phase === 'playing');
    if (phase === 'playing') {
      counts = { seq: me.seq, correct: me.correct, wrong: me.wrong, recent: me.recent, done: me.done, took: 0 };
      combo = 0;
      aimSeen = 0;
      answered = me.done;
      lastShown = state.last?.id ?? 0;
      notice = { tone: 'info', main: '開打了！打對字母就能打魔王', until: Date.now() + 3000 };
      gradeSelect.value = me.grade;
      if (!view) view = createSpriteView(find('boss-sprite'), 0.6);
      view.show('@dragon');
      effects ||= createEffects(find('battle-fx'));
      game.restart();
    } else if (phase === 'lobby') {
      find('boss-start').disabled = false;
      show('boss-broken', from === 'playing'); // 正常打完會先看到結束畫面
      if (from && gradeSelect.value !== me.grade) tell('grade', { conn, grade: gradeSelect.value });
    } else {
      const again = find('boss-again');
      again.disabled = true; // 學生可能還在打字，等一下才能按
      setTimeout(() => { again.disabled = false; }, 1500);
      const correct = from === 'playing' ? Math.max(counts.correct, me.correct) : me.correct;
      find('boss-over-title').textContent = state.outcome === 'win' ? '打贏了！全班一起打倒大魔王' : '時間到，魔王贏了';
      find('boss-over-text').textContent = state.outcome === 'win' ? `你打對了 ${correct} 個字母。`
        : `全班打掉了魔王 ${Math.floor((1 - state.bossHp / state.bossMax) * 100)}% 的血，還差 ${state.bossHp}。你打對了 ${correct} 個字母。`;
      find('boss-over').classList.toggle('lost', state.outcome !== 'win');
      find('boss-over-speed').textContent = `你${speedText(correct)}`;
    }
  }

  function applyAim() {
    const { aim, last } = state;
    if (aim && aim.id !== aimSeen) {
      aimSeen = aim.id;
      // 倒數從這個畫面看到瞄準的那一刻算起。
      aimEnd = Date.now() + Math.min(aim.durationMs, aim.leftMs + config.GRACE_SECONDS * 1000);
      if (aim.mine && answered !== aim.id) enterTemp('defend');
    }
    if (last && last.id > lastShown) {
      lastShown = last.id;
      showResult(last);
    }
  }

  function showResult(last) {
    const who = last.mine ? '' : `${last.number} 號`;
    const miss = last.lost ? '少 1 顆愛心' : '只剩 1 顆愛心，試玩版先不扣';
    const text = {
      self: ['good', last.mine ? '擋下了！' : `${who}擋下了！`],
      rescued: ['good', last.mine ? '同學救到你了！' : last.iHelped ? `你救到 ${who}了！` : `${who}被救到了！`],
      missed: ['bad', `${who}沒擋下，${miss}`],
      canceled: ['info', '這次瞄準取消了'],
    }[last.outcome];
    notice = { tone: text[0], main: text[1], sub: text[0] === 'good' ? '魔王暈了，全班傷害加倍' : '', until: Date.now() + RESULT_MS };
    if (temp?.id !== last.id || temp.finished) return;
    if (temp.role === 'rescue' && text[0] === 'good') {
      // 救援單字打到一半人就得救了（本人自己擋下或別人先打完）：先讓學生看到「救到了」，再換回自己的字。
      notice.main = '救到了！';
      temp.finished = true;
      releaseLater(temp.id, 900);
    } else releaseTemp();
  }

  // ---------- 防禦和救援單字 ----------
  function enterTemp(role) {
    temp = { id: state.aim.id, role, number: state.aim.number, shownAt: Date.now(), finished: false };
    game.holdWord(state.aim.word);
    wordStatus.textContent = role === 'defend' ? '打完這個短字就能擋下' : '打完這個短字幫忙救人';
    bufferUntil = Date.now() + config.SWITCH_BUFFER_MS;
  }

  function releaseTemp() {
    if (!temp) return;
    temp = null;
    game.releaseWord();
    bufferUntil = Date.now() + config.SWITCH_BUFFER_MS;
  }

  function releaseLater(id, delay) {
    setTimeout(() => {
      if (temp?.id !== id) return;
      releaseTemp();
      render();
    }, delay);
  }

  function rescue() {
    const { aim } = state;
    if (!aim || aim.mine || !aim.need || temp || aim.iHelped || answered === aim.id || Date.now() > aimEnd) return;
    enterTemp('rescue');
    render();
  }

  // ---------- 時間到的檢查 ----------
  function watch() {
    const silent = Date.now() - heardAt;
    if (silent > config.GIVE_UP_SECONDS * 1000) return drop('連不上老師的電腦，先改成自己練習。');
    if (silent > config.RECONNECT_SECONDS * 1000) {
      show('boss-net', true);
      if (Date.now() >= retryAt) {
        retryAt = Date.now() + RETRY_MS;
        join();
      }
    }
    if (temp && !temp.finished && Date.now() > aimEnd) {
      releaseTemp();
      wordStatus.textContent = '時間到，換回自己的字';
    }
    if (phase === 'playing') render();
  }

  // ---------- 離開 ----------
  function drop(why) {
    if (mode === 'off') return;
    mode = 'off';
    timers.forEach(clearInterval);
    stream?.close();
    stream = null;
    releaseTemp();
    game.lockControls(false);
    phase = '';
    round = 0;
    state = null;
    document.body.classList.remove('boss-on', 'boss-playing');
    arenaBox.classList.remove('boss-aimed', 'boss-call', 'boss-stunned');
    for (const id of ['boss-choice', 'boss-lobby', 'boss-over', 'boss-top', 'boss-alert', 'boss-trial', 'boss-net']) show(id, false);
    game.restart(); // 換一個新字，單人對戰的怪物血量才會對
    find('boss-note-text').textContent = why || '現在是自己練習。'; // 放在單字上方，打字時不會被蓋掉
    show('boss-note', true);
  }

  // 改成自己練習以後，再回到「加入大魔王」。
  function choose() {
    mode = 'choice';
    document.body.classList.add('boss-on');
    find('boss-choice-note').textContent = '';
    show('boss-note', false);
    show('boss-choice', true);
    window.scrollTo(0, 0);
  }

  function leave() {
    if (mode === 'joined') tell('leave', { conn });
    drop('');
  }

  // ---------- 顯示 ----------
  const seconds = () => Math.max(0, Math.ceil((aimEnd - Date.now()) / 1000));

  function speedText(correct) {
    const time = state.me.activeMs / 1000;
    return `每秒打 ${(time >= 1 ? correct / time : 0).toFixed(1)} 個字母`;
  }

  // 單字旁邊的大提示：回傳 [顏色, 大字, 小字]。
  function alertNow() {
    const { aim } = state;
    const count = aim && `再 ${Math.max(1, aim.need - aim.helped)} 個人打完就救到`;
    if (temp && !temp.finished) {
      return temp.role === 'defend' ? ['danger', '魔王瞄準你！快打完這個字', `剩 ${seconds()} 秒`]
        : ['call', `去救 ${temp.number} 號！打完這個字`, `剩 ${seconds()} 秒　${count ?? ''}`];
    }
    if (aim?.mine) {
      return answered === aim.id ? ['good', '打完了！', '擋住魔王！'] : ['danger', '時間到了！', '結果馬上出來…'];
    }
    if (aim) {
      if (answered === aim.id || aim.iHelped) return ['call', `你的救援完成了！`, `${aim.number} 號　${count}`];
      if (aim.need && Date.now() <= aimEnd) return ['call', `魔王鎖定 ${aim.number} 號！按 Enter 去救`, `剩 ${seconds()} 秒　${count}`];
      return ['call', `魔王鎖定 ${aim.number} 號！`, ''];
    }
    if (notice && Date.now() < notice.until) return [notice.tone, notice.main, state.stunned && notice.sub || '']; // 魔王不暈了，就不再寫傷害加倍
    return null;
  }

  function render() {
    if (mode !== 'joined' || !state) return;
    const { me } = state;
    show('boss-choice', false);
    show('boss-lobby', phase === 'lobby');
    show('boss-over', phase === 'over');
    show('boss-top', phase === 'playing');
    show('boss-alert', phase === 'playing');
    show('boss-trial', phase === 'playing');
    if (phase === 'lobby') {
      find('boss-lobby-title').textContent = `等待開始（你是 ${me.number} 號）`;
      find('boss-who').textContent = `已進場：${state.humans.map(number => `${number} 號`).join('、')}`;
    }
    if (phase !== 'playing') return;

    find('boss-me').textContent = `你是 ${me.number} 號`;
    find('boss-bar').style.width = `${state.bossHp / state.bossMax * 100}%`;
    find('boss-hp-text').textContent = `${state.bossHp} / ${state.bossMax}`;
    const left = Math.ceil(state.leftMs / 1000);
    find('boss-time').textContent = `剩 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

    const hearts = find('player-hp');
    if (hearts.children.length !== me.maxHp || hearts.querySelectorAll('.full').length !== me.hp) {
      hearts.replaceChildren(...Array.from({ length: me.maxHp }, (_, n) => {
        const heart = document.createElement('i');
        heart.className = n < me.hp ? 'full' : '';
        return heart;
      }));
    }
    hearts.setAttribute('aria-label', `血量 ${me.hp} / ${me.maxHp}`);
    find('combo').textContent = combo > 1 ? `連擊 ${combo}` : '';

    const alert = alertNow();
    const box = find('boss-alert');
    box.className = alert ? alert[0] : 'quiet';
    // 內容沒變就不重寫，螢幕報讀才不會一直重念。
    for (const [id, text] of [['boss-alert-main', alert?.[1] ?? ''], ['boss-alert-sub', alert?.[2] ?? '']]) {
      if (find(id).textContent !== text) find(id).textContent = text;
    }
    const aimedAtMe = Boolean(state.aim?.mine) && answered !== state.aim.id;
    arenaBox.classList.toggle('boss-aimed', aimedAtMe);
    arenaBox.classList.toggle('boss-call', Boolean(state.aim && !state.aim.mine));
    arenaBox.classList.toggle('boss-stunned', state.stunned);
    find('boss-mood').textContent = state.stunned ? '★ 暈了！傷害 2 倍 ★' : '大魔王';
    find('boss-speed').textContent = speedText(counts.correct);
    find('boss-aimme').disabled = me.forced;
    find('boss-trial-note').textContent = me.forced ? '試玩專用：下一次會瞄準你' : '試玩專用';
  }

  // ---------- 代替單人對戰的物件 ----------
  function count(right) {
    if (right) counts.correct += 1;
    else counts.wrong += 1;
    counts.recent = (counts.recent + (right ? '1' : '0')).slice(-config.RECENT_LETTERS);
  }

  const shake = (frames, still, duration) => find('boss-sprite').animate(calm.matches ? [still, still] : frames, { duration });

  const fighter = {
    meet() {},
    isOver: () => false,
    clean: () => false,
    hp: () => state.me.hp,
    hit() {
      count(true);
      combo += 1;
      effects.play(EFFECTS[combo % EFFECTS.length], find('player-sprite'), find('boss-sprite'), 0.9);
      shake([{ transform: 'none', filter: 'none' }, { transform: 'translateX(8px)', filter: 'brightness(1.7)', offset: 0.5 }, { transform: 'none', filter: 'none' }],
        { filter: 'brightness(1.5)' }, 220);
      find('combo').textContent = combo > 1 ? `連擊 ${combo}` : '';
      return '';
    },
    miss() {
      count(false);
      combo = 0;
      find('combo').textContent = '';
      shake([{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { transform: 'scale(1.05)' }, 180);
      return false;
    },
  };

  // ---------- 按鈕 ----------
  press('boss-join', () => join());
  press('boss-solo', leave);
  press('boss-back', choose);
  press('boss-lobby-solo', leave);
  press('boss-over-solo', leave);
  press('boss-start', () => {
    find('boss-start').disabled = true;
    tell('start', { conn, round, bots: Number(find('boss-bots').value), speed: find('boss-bot-speed').value });
    setTimeout(() => { find('boss-start').disabled = false; }, 2000);
  });
  press('boss-again', () => tell('again', { conn, round }));
  press('boss-aimme', () => tell('aimme', { conn, round }));
  for (const id of ['boss-bots', 'boss-bot-speed']) find(id).addEventListener('change', event => event.currentTarget.blur());

  // 分頁裡只暫存一個隨機代號，讓服務認得出是同一台；關掉分頁就消失。
  function tabToken() {
    const fresh = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
    try {
      const saved = sessionStorage.getItem('typing-boss-token');
      if (saved) return saved;
      sessionStorage.setItem('typing-boss-token', fresh);
    } catch { /* 瀏覽器不讓網頁存東西時，重新整理後要等 10 秒 */ }
    return fresh;
  }

  // ---------- 給 game.js 的接點 ----------
  return {
    // 登入後先選模式；回傳 true 代表先不要出題。
    login(fiveDigits) {
      seat = fiveDigits;
      token = tabToken();
      choose();
      find('record-status').textContent = '試玩版：打的字不會存成績。';
      return true;
    },
    arena: () => (mode === 'joined' && phase === 'playing' ? fighter : null),
    // 回傳 true 代表這個按鍵不要當成打字。
    key(event) {
      if (mode === 'off') return false;
      if (mode !== 'joined' || phase !== 'playing') {
        // 空白鍵會讓網頁往下捲，按鈕就跑出畫面；焦點在按鈕或選單上時照常。
        if (event.key === ' ' && !event.target.closest('button, select, input')) event.preventDefault();
        return true;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) rescue();
        return true;
      }
      return Boolean(temp?.finished);
    },
    forgive: () => mode === 'joined' && Date.now() < bufferUntil,
    missText(expected) {
      if (mode !== 'joined' || phase !== 'playing') return null;
      return expected === ' ' ? '這裡是空格，要按空白鍵' : '字母不符，請依序輸入上方單字';
    },
    wordText: () => (mode === 'joined' && phase === 'playing' ? '照著上面的英文單字打，每個字母都會打到魔王' : null),
    doneText() {
      if (mode !== 'joined' || phase !== 'playing') return null;
      return temp ? '打完了！' : '魔王扣血了！';
    },
    tempDone() {
      if (!temp || temp.finished) return;
      temp.finished = true;
      answered = temp.id;
      Object.assign(counts, { done: temp.id, took: Date.now() - temp.shownAt });
      send();
      releaseLater(temp.id, 500);
      render();
    },
    gradeChanged(grade) {
      if (mode === 'off') return false;
      if (mode === 'joined' && phase === 'lobby') tell('grade', { conn, grade });
      return true;
    },
    progressLoaded() {}, // 第三階段用來算徽章加成
  };
};
