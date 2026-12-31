// 打大魔王的學生畫面。只有教師電腦的服務會把它加進首頁；game.js 透過接點呼叫這裡。
// 這裡只拿得到五碼座號，拿不到生日。
window.createBoss = game => {
  const find = id => document.getElementById(id);
  const gradeSelect = find('grade-select'), arenaBox = find('battle'), wordStatus = find('word-status'), currentWordBox = find('current-word');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  // 全班版只有老師能開始和結束；試玩版學生畫面有設定和按鈕。
  const trial = document.querySelector('meta[name="boss-mode"]')?.content !== 'class';
  const RESULT_MS = 4500;
  const INTRO_MS = 5000;      // 中途加入時，簡短規則顯示多久
  const STATUS_MS = 2500;     // 換回自己的字以後，下面那行幾毫秒後回到平常那句
  // 備用連線：一直開著的連線（SSE）不通時每秒問一次；之後每隔一陣子再試一次 SSE。平常每 2 秒量一次延遲。
  const POLL_MS = 1000, PING_MS = 2000, STREAM_RETRY_MS = 30000;
  const KINDS = {
    fire: { name: '火焰', warn: '火焰要來了！', hint: '等一下換一個短字，打完就不會燒到', now: '火焰！打完這個字才不會燒到' },
    ice: { name: '冰凍', warn: '冰凍要來了！', hint: length => `等一下換一個 ${length} 個字母的字，打完就解凍`, now: '冰凍！打完這個字就解凍' },
    fog: { name: '黑霧', warn: '黑霧要來了！', hint: '等一下英文只給看一下，要看圖和中文拼', now: '黑霧！看圖和中文拼出來' },
  };
  const AWARDS = { rescue: ['救援王', '次'], improve: ['進步最多', '分'], streak: ['最長連擊', '下'] };

  let mode = 'off';  // off 單人練習、choice 剛登入還沒選、joined 已加入大魔王
  let seat = '', token = '', conn = '', stream = null, config = null;
  let state = null, phase = '', round = 0; // 服務最後送來的狀態
  let counts = null;                       // 這一場自己打的累計數字，送給服務的就是它
  let temp = null;                         // 正在打的防禦、救援或範圍技單字
  let answered = new Set();                // 這一場打完過的事件編號
  let aimSeen = 0, aimEnd = 0, areaSeen = 0, areaEnd = 0, shown = { aim: 0, area: 0, revive: 0 }, notice = null, raged = false;
  let heardAt = 0, joining = false, bufferUntil = 0, run = 0;
  let slipped = false; // 現在這個字（不含換上來的字）按錯過了沒有
  let polling = false, asking = false, askedAt = 0, streamAt = 0, streamTryAt = 0, delay = -1, newest = 0, joinLost = false;
  let progress = null, sentBadges = '', loginNote = '';
  let timers = [], view = null, effects = null, bossShown = '';
  let statusTimer = 0, introTimer = 0;
  // 名字結尾是數字時（假同學 1）後面接中文要空一格。
  const named = name => (/\d$/.test(name) ? `${name} ` : name);

  // ---------- 畫面元件 ----------
  const ACT = '<span class="no-hand">打</span><span class="by-hand">寫</span>'; // 說明文字裡的動詞跟著輸入方式換
  const make = (html, place, parent) => {
    const holder = document.createElement('template');
    holder.innerHTML = html.trim();
    const element = holder.content.firstChild;
    parent.insertBefore(element, place);
    return element;
  };
  const panel = find('vocabulary-panel');
  make(`<div id="boss-choice" class="boss-card" hidden>
    <p class="boss-title">要和全班一起打大魔王嗎？</p>
    <p class="boss-login-note" role="status" hidden></p>
    <div class="boss-buttons"><button id="boss-join" type="button" class="sound-button boss-main">加入大魔王</button>
      <button id="boss-solo" type="button" class="sound-button">自己練習</button></div>
    <p id="boss-choice-note" role="status"></p>
  </div>`, arenaBox, panel);
  make(`<div id="boss-lobby" class="boss-card" hidden>
    <p id="boss-lobby-title" class="boss-title"></p>
    <p class="boss-login-note" role="status" hidden></p>
    <p id="boss-broken" role="status" hidden>剛才那一場中斷了，不算輸。可能是老師的電腦重開過，或是斷線太久。等大家進來，再重新開始。</p>
    <p id="boss-wait" class="boss-wait" hidden>等老師按開始。</p>
    <p id="boss-power"></p>
    <ul class="boss-how">
      <li>照著英文單字${ACT}，${ACT}對一個字母魔王就扣血。5 分鐘內打倒牠，全班就贏。</li>
      <li>畫面變<b class="red">紅色</b>：魔王瞄準你了，快${ACT}完換上來的短字，沒${ACT}完少 1 顆愛心。</li>
      <li>畫面變<b class="yellow">黃色</b>：同學被瞄準或倒下了，按<b><span class="no-hand"> Enter<span class="by-touch"> 救人</span> </span><span class="by-hand">「救人」</span></b>再${ACT}完短字就能幫他。</li>
      <li><b class="orange">火焰</b>、<b class="blue">冰凍</b>、<b class="purple">黑霧</b>：全班都換一個字，時間內${ACT}完才不會受傷。</li>
      <li>愛心沒了會倒下：繼續${ACT}字就能站起來。太多人倒下、來不及站起來，就輸了。</li>
    </ul>
    <p id="boss-who"></p>
    <div class="boss-settings" id="boss-settings" hidden><b>試玩設定</b>
      <label>假同學 <select id="boss-bots"></select></label>
      <label>假同學速度 <select id="boss-bot-speed">
        <option value="slow">慢（每秒 0.2 個字母）</option><option value="normal" selected>普通（每秒 0.3 個字母）</option><option value="fast">快（每秒 0.6 個字母）</option>
      </select></label>
      <label>魔王血量 <select id="boss-scale">
        <option value="lowest">少很多（打贏不升級）</option><option value="low">少一點（打贏不升級）</option><option value="normal" selected>標準</option><option value="high">多一點</option><option value="highest">多很多</option>
      </select></label>
      <label>等級 <select id="boss-level"></select></label>
      <label>徽章方向 <select id="boss-style"></select></label>
      <label>緊張程度 <select id="boss-tension"></select></label>
      <small id="boss-setting-note"></small>
      <details id="boss-details"><summary>徽章和作答秒數的詳細說明</summary><p id="boss-perks"></p></details></div>
    <div class="boss-buttons"><button id="boss-start" type="button" class="sound-button boss-main" hidden>開始</button>
      <button id="boss-lobby-solo" type="button" class="sound-button">改成自己練習</button></div>
  </div>`, arenaBox, panel);
  make(`<div id="boss-over" class="boss-card" hidden>
    <p id="boss-over-title" class="boss-title" role="status"></p>
    <p class="boss-login-note" role="status" hidden></p>
    <p id="boss-over-text"></p>
    <ul id="boss-awards"></ul>
    <p id="boss-over-speed"></p>
    <p id="boss-over-badge"></p>
    <p id="boss-over-wait" class="boss-wait" hidden>等老師開下一場。</p>
    <div class="boss-buttons"><button id="boss-again" type="button" class="sound-button boss-main" hidden>再打一場</button>
      <button id="boss-over-solo" type="button" class="sound-button">改成自己練習</button></div>
  </div>`, arenaBox, panel);
  make(`<div id="boss-note" hidden><span id="boss-note-text" role="status"></span> <button id="boss-back" type="button" class="sound-button">回去打大魔王</button></div>`, arenaBox, panel);
  make(`<div id="boss-top" hidden>
    <b id="boss-me"></b><span>魔王血量</span>
    <div class="boss-track"><div id="boss-bar"></div></div>
    <b id="boss-hp-text"></b><span id="boss-time"></span><span id="boss-shield-state"></span>
  </div>`, arenaBox, panel);
  const wordBox = arenaBox.querySelector('.battle-word');
  make(`<div id="boss-alert" role="status" hidden><p id="boss-alert-main"></p>
    <p class="boss-alert-row"><span id="boss-alert-sub"></span> <button id="boss-shield" type="button" hidden></button></p></div>`, wordBox.firstChild, wordBox);
  make(`<canvas id="boss-pic" role="img" aria-label="這個字的圖" hidden></canvas>`, null, wordBox);
  make(`<p id="boss-ime" role="status" hidden>請切成英文輸入（按 Shift）</p>`, currentWordBox.nextSibling, currentWordBox.parentNode);
  make(`<div id="boss-intro" role="status" hidden>
    <p><b class="red">紅色</b>：魔王瞄準你，快${ACT}完換上來的短字。</p>
    <p><b class="yellow">黃色</b>：同學需要幫忙，按<b><span class="no-hand"> Enter<span class="by-touch"> 救人</span></span><span class="by-hand">「救人」</span></b>。</p>
    <small>點一下畫面或按任意鍵開始（5 秒後自動開始）</small></div>`, null, document.body);
  make(`<div class="fighter boss-fighter">
    <p id="boss-mood"></p><canvas id="boss-sprite" class="word-sprite" role="img" aria-label="大魔王"></canvas>
  </div>`, find('battle-fx'), arenaBox);
  make(`<canvas id="boss-raid" class="battle-fx" aria-hidden="true"></canvas>`, find('battle-fx'), arenaBox);
  make(`<div id="boss-raid-names" class="raid-names" aria-hidden="true"></div>`, find('battle-fx'), arenaBox);
  let raid = null; // 其他同學的黑影和魔王的攻擊動作
  make(`<p id="boss-speed"></p>`, null, arenaBox);
  make(`<p id="boss-trial" hidden><button id="boss-aimme" type="button" class="sound-button">讓魔王下一次瞄準我</button> <span id="boss-trial-note">試玩專用</span></p>`,
    wordStatus.nextSibling, panel);
  make(`<div id="boss-net" role="status" hidden>正在重新連線…</div>`, null, document.body);
  make(`<div id="boss-doom" role="status" hidden></div>`, null, document.body);
  const picture = createSpriteView(find('boss-pic'));

  const show = (id, on) => { find(id).hidden = !on; };
  const say = (id, text) => { if (find(id).textContent !== text) find(id).textContent = text; };
  const press = (id, action) => find(id).addEventListener('click', event => {
    event.currentTarget.blur(); // 把焦點還給遊戲，免得打字時的 Enter 按到按鈕
    action();
  });

  // 登入的重要提醒（例如座號或生日可能打錯）寫在頁首，打大魔王時頁首收起來了，要搬到卡片上。
  const help = find('student-id-help');
  new MutationObserver(() => {
    loginNote = help.classList.contains('notice') ? help.textContent : '';
    showLoginNote();
  }).observe(help, { childList: true, attributes: true, attributeFilter: ['class'], characterData: true, subtree: true });
  function showLoginNote() {
    for (const note of document.querySelectorAll('.boss-login-note')) {
      note.hidden = !loginNote;
      note.textContent = loginNote;
    }
  }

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
        const why = reply.reason === 'busy'
          ? `再看一次你的座號有沒有打錯（你打的是 ${Number(seat.slice(3))} 號；重新整理網頁可以重打）。沒打錯的話，等 10 秒再按一次；還是不行就請老師幫忙。`
          : '人數滿了，進不去。';
        if (first) find('boss-choice-note').textContent = why;
        else drop(why);
        return;
      }
      joinLost = false;
      conn = reply.conn;
      config = reply.config;
      sentBadges = '';
      polling = false;
      newest = 0;
      if (first) begin();
      // 試玩版重新整理後，選單照服務記得的那一組，不要跳回第一個。
      if (first && trial) {
        for (const name of ['style', 'tension']) find(`boss-${name}`).value = reply.state.setting[name];
        settingNote();
      }
      listen();
      receive(reply);
      sendBadges();
    } catch {
      joinLost = true; // 服務可能已經收到、只是回覆丟了
      if (first) find('boss-choice-note').textContent = '連不上老師的電腦。可以再按一次，或先自己練習。';
    } finally {
      joining = false;
    }
  }

  function begin() {
    mode = 'joined';
    heardAt = Date.now();
    if (trial) {
      find('boss-bots').replaceChildren(...Array.from({ length: config.BOTS_MAX + 1 }, (_, n) => new Option(`${n} 個`, n)));
      find('boss-bots').value = config.BOTS_DEFAULT;
      find('boss-level').replaceChildren(...Array.from({ length: config.MAX_LEVEL }, (_, n) => new Option(`第 ${n + 1} 級`, n + 1)));
      for (const name of ['style', 'tension']) {
        find(`boss-${name}`).replaceChildren(...config.choices[name].map(item => new Option(item.name, item.key)));
      }
      settingNote();
    }
    timers = [setInterval(watch, 100), setInterval(send, config.REPORT_MS), setInterval(sendBadges, 1000)];
  }

  function listen() {
    stream?.close();
    const source = new EventSource(`api/events?conn=${conn}`);
    stream = source;
    streamAt = streamTryAt = Date.now();
    source.onmessage = event => {
      if (source !== stream) return;
      streamAt = Date.now();
      polling = false; // SSE 通了，不用再每秒問
      receive(JSON.parse(event.data));
      if (mode === 'joined' && Date.now() - askedAt > PING_MS) ask();
    };
    source.onerror = () => { if (source === stream) polling = true; };
  }

  // 兩種連線送來的訊息格式相同；同時送來時丟掉比較舊的。
  function receive(data) {
    if (mode !== 'joined') return;
    if (data.state) {
      if (data.n > newest) {
        newest = data.n;
        apply(data.state);
      }
    } else if (data.gone && !joining && !joinLost) drop('這個座號換到另一台電腦了，這台改成自己練習。');
    else if (data.gone || data.unknown) { // 服務重開過，重新進場
      stream?.close();
      polling = true; // 重新進場也沒成功的話，每秒再問一次
      join();
    }
  }

  // 每秒問一次時順便拿狀態；SSE 通的時候只量延遲，也讓服務知道這台還在。
  async function ask() {
    if (asking) return;
    asking = true;
    askedAt = Date.now();
    const from = performance.now(), used = conn;
    try {
      const data = await api('poll', { conn, delay, state: polling });
      delay = Math.round(performance.now() - from);
      if (used === conn) receive(data);
    } catch { /* 沒回應就等下一次 */ } finally {
      asking = false;
    }
  }

  // 每 0.5 秒送一次累計進度；重送、晚到都沒關係。
  function send() {
    if (mode !== 'joined' || phase !== 'playing') return;
    counts.seq += 1;
    const used = conn;
    api('report', { conn, round, ...counts }).then(reply => {
      if (reply.reason === 'unknown' && used === conn) receive(reply);
    }).catch(() => {});
  }

  // ---------- 徽章戰力 ----------
  // 徽章的分類看它的圖示：數字是「打完幾個不同的字」，「連」開頭是連續沒打錯，其他是打完整個年級。
  function badgeCounts() {
    const got = BADGES.filter(badge => badge.value(progress) >= badge.goal);
    const attack = got.filter(badge => /^\d+$/.test(badge.icon)).length;
    const hearts = got.filter(badge => badge.icon.startsWith('連')).length;
    return { attack, hearts, shield: got.length - attack - hearts };
  }

  // 讀到進度或得到新徽章時回報；服務只增不減，重送不會多加。
  function sendBadges() {
    if (mode !== 'joined' || !progress) return;
    const badges = badgeCounts();
    const key = JSON.stringify(badges);
    if (key === sentBadges) return;
    sentBadges = key;
    api('badges', { conn, ...badges }).catch(() => { sentBadges = ''; });
  }

  function badgeHint() {
    if (!progress) return '';
    const next = BADGES.find(badge => /^\d+$/.test(badge.icon) && badge.value(progress) < badge.goal);
    return next ? `再打 ${next.goal - progress.done.size} 個新的字，攻擊力就會變高。` : '攻擊力已經加到最高了。';
  }

  // ---------- 狀態變化 ----------
  function apply(next) {
    heardAt = Date.now();
    show('boss-net', false);
    const entering = next.phase !== phase || next.round !== round;
    const late = !phase && next.phase === 'playing'; // 打到一半才進來
    const from = phase;
    state = next;
    if (entering) {
      phase = next.phase;
      round = next.round;
      enter(from);
      if (late && next.me.intro) intro();
    }
    if (phase === 'playing') applyEvents();
    render();
  }

  function enter(from) {
    const { me } = state;
    releaseTemp();
    window.scrollTo(0, 0); // 每次換畫面都回到最上面，按鈕才看得到
    document.body.classList.toggle('boss-playing', phase === 'playing');
    game.lockControls(phase === 'playing');
    if (phase === 'playing') {
      counts = { seq: me.seq, correct: me.correct, wrong: me.wrong, recent: me.recent, words: me.words, missed: me.missed, streak: me.streak, done: [] };
      run = 0;
      slipped = false;
      aimSeen = 0;
      areaSeen = 0;
      answered = new Set();
      shown = { aim: state.last?.id ?? 0, area: state.lastArea?.id ?? 0, revive: state.lastRevive?.id ?? 0 };
      raged = state.enraged;
      notice = { tone: 'info', main: `開打了！${verb()}對字母就能打魔王`, until: Date.now() + 5000,
        sub: `你有 ${me.maxHp} 顆愛心` };
      gradeSelect.value = me.grade;
      if (!view) view = createSpriteView(find('boss-sprite'), 0.6);
      bossShown = '';
      effects ||= createEffects(find('battle-fx'));
      raid ||= createRaid(find('boss-raid'), find('boss-raid-names'), { pixel: 2, boss: find('boss-sprite'), hero: find('player-sprite'), field: raidField });
      raid.reset();
      game.restart();
    } else if (phase === 'lobby') {
      find('boss-start').disabled = false;
      show('boss-broken', from === 'playing'); // 正常打完會先看到結束畫面
      if (from && gradeSelect.value !== me.grade) tell('grade', { conn, grade: gradeSelect.value });
    } else showOver(from === 'playing' ? Math.max(counts.correct, me.correct) : me.correct);
    show('boss-doom', false);
    show('boss-ime', false);
    if (phase !== 'playing') { closeIntro(); raid?.reset(); } // 打完就停掉團戰動畫
  }

  // 黑影站在勇者和魔王中間；畫面太窄就站在最下面一排。
  function raidField(box) {
    const hero = find('player-sprite').getBoundingClientRect(), boss = find('boss-sprite').parentElement.getBoundingClientRect(); // 用外框量，魔王撲過來時隊形才不會跟著動
    const left = hero.left - box.left + hero.width * 0.85, right = boss.left - box.left + boss.width * 0.2;
    return right - left > 140 ? { left, right, top: box.height * 0.42, bottom: box.height - 14 }
      : { left: 10, right: box.width - 10, top: box.height - 70, bottom: box.height - 8 };
  }

  function intro() {
    show('boss-intro', true);
    clearTimeout(introTimer);
    introTimer = setTimeout(closeIntro, INTRO_MS);
  }
  function closeIntro() {
    clearTimeout(introTimer);
    show('boss-intro', false);
  }
  find('boss-intro').addEventListener('click', closeIntro);

  function showOver(correct) {
    const { outcome, reason, result } = state;
    if (trial) {
      const again = find('boss-again');
      again.disabled = true; // 學生可能還在打字，等一下才能按
      setTimeout(() => { again.disabled = false; }, 1500);
    }
    say('boss-over-title', outcome === 'win' ? '打贏了！全班一起打倒大魔王' : outcome === 'stopped' ? '這一場提早結束了'
      : reason !== 'down' ? '時間到，魔王贏了' : !result.few ? '過半的人倒下了，魔王贏了'
        : state.me.down ? '你倒下了，沒來得及站起來' : '同學倒下了，沒來得及救起來');
    say('boss-over-text', outcome === 'win' ? `你打對了 ${correct} 個字母。`
      : outcome === 'stopped' ? `老師按了結束，這一場不算輸贏。你打對了 ${correct} 個字母。`
        : `全班打掉了魔王 ${100 - result.leftPercent}% 的血，還差 ${state.bossHp}。你打對了 ${correct} 個字母。`);
    find('boss-over').classList.toggle('lost', outcome === 'lose');
    find('boss-awards').replaceChildren(...result.awards.map(award => {
      const item = document.createElement('li'), name = document.createElement('b');
      const [title, unit] = AWARDS[award.kind];
      name.textContent = title;
      item.classList.toggle('mine', award.seats.includes(state.me.number));
      item.append(name, ` ${award.seats.map(number => `${number} 號`).join('、')}（${award.kind === 'improve' ? `後半場正確率多 ${award.value} 分` : `${award.value} ${unit}`}）`);
      return item;
    }));
    say('boss-over-speed', `你${speedText(correct)}。`);
    say('boss-over-badge', badgeHint());
  }

  // 服務送來的事件：先收掉已經結束的，再接新的。
  function applyEvents() {
    const { aim, area, me, last, lastArea, lastRevive } = state;
    if (last && last.id > shown.aim) {
      shown.aim = last.id;
      showAimResult(last);
    }
    if (lastArea && lastArea.id > shown.area) {
      shown.area = lastArea.id;
      showAreaResult(lastArea);
    }
    if (lastRevive && lastRevive.id > shown.revive) {
      shown.revive = lastRevive.id;
      showRevive(lastRevive);
    }
    if (state.enraged && !raged) {
      raged = true;
      notice = { tone: 'bad', main: '魔王狂暴了！', sub: '牠攻擊變快，全班傷害也提高', until: Date.now() + RESULT_MS };
    }
    if (temp && !temp.finished) {
      // 有人站起來了、要打的字數變回 3 個時，換上的短字也收掉，大字才不會寫錯。
      const gone = temp.role === 'revive' ? me.down?.id !== temp.id || !me.down.word
        : temp.role === 'save' ? !state.ghosts.some(ghost => ghost.id === temp.id)
        : temp.role === 'area' ? area?.id !== temp.id : aim?.id !== temp.id;
      if (gone || (me.down && temp.role !== 'revive')) releaseTemp();
    }
    // 只有自己一個人倒下：換上一個短字，打完就站起來。
    if (me.down?.word && !temp && !answered.has(me.down.id)) enterTemp('revive', me.down.id, me.down.word, Infinity);
    if (aim && aim.id !== aimSeen) {
      aimSeen = aim.id;
      // 倒數從這個畫面看到瞄準的那一刻算起。
      aimEnd = Date.now() + Math.min(aim.durationMs, aim.leftMs + config.GRACE_SECONDS * 1000);
      if (aim.mine && !answered.has(aim.id)) enterTemp('defend', aim.id, aim.word, aimEnd);
    }
    if (area && area.state === 'answer' && area.id !== areaSeen) {
      areaSeen = area.id;
      areaEnd = Date.now() + Math.min(area.durationMs, area.leftMs + config.GRACE_SECONDS * 1000);
      if (!me.down && !area.iDone && !answered.has(area.id)) enterTemp('area', area.id, area.word, areaEnd, { kind: area.kind });
    }
  }

  // 救援單字打到一半人就得救了：先讓學生看到，再換回自己的字。
  function holdThenRelease(id, main) {
    notice.main = main;
    temp.finished = true;
    releaseLater(id, 900);
  }

  function showAimResult(last) {
    const who = last.mine ? '' : named(last.name);
    const miss = last.lost ? '少 1 顆愛心' : '這次沒有扣血';
    const text = {
      self: ['good', last.mine ? '擋下了！' : `${who}擋下了！`],
      rescued: ['good', last.mine ? '同學救到你了！' : last.iHelped ? `你救到 ${who}了！` : `${who}被救到了！`],
      missed: ['bad', `${who}沒擋下，${miss}`],
      canceled: ['info', '這次瞄準取消了'],
    }[last.outcome];
    notice = { tone: text[0], main: text[1], sub: text[0] === 'good' ? '魔王暈了，全班傷害加倍' : '', until: Date.now() + RESULT_MS, stunOnly: text[0] === 'good' };
    if (temp?.id !== last.id || temp.finished) return;
    if (temp.role === 'rescue' && text[0] === 'good') holdThenRelease(temp.id, '救到了！');
    else releaseTemp();
  }

  function showAreaResult(result) {
    const { name } = KINDS[result.kind];
    const [tone, main, sub] = result.outcome === 'shielded' ? ['good', `護盾擋下${name}！`, `${named(state.shield.name)}開的護盾，全班沒事${state.stunned ? '，魔王也暈了' : ''}`]
      : result.finished ? ['good', `躲過${name}了！`, result.passed ? '' : '打完的人不到八成，沒打完的扣 2 顆愛心']
        : result.lost ? ['bad', `被${name}打中，少 ${result.lost} 顆愛心`, result.passed ? '' : '全班打完的人不到八成']
          : ['info', `${name}結束了`, ''];
    notice = { tone, main, sub, until: Date.now() + RESULT_MS };
    if (temp?.role === 'area' && temp.id === result.id) releaseTemp();
  }

  function showRevive(revive) {
    const [main, sub] = revive.mine ? ['復活了！帶 2 顆愛心回來', revive.how === 'saved' ? '同學救了你' : '靠自己打回來的']
      : revive.iHelped ? [`你救活 ${named(revive.name)}了！`, ''] : [`${named(revive.name)}復活了`, ''];
    notice = { tone: 'good', main, sub, until: Date.now() + (revive.mine || revive.iHelped ? RESULT_MS : 2000) };
    if (temp?.role === 'save' && temp.id === revive.id && !temp.finished) holdThenRelease(temp.id, '救活了！');
    if (temp?.role === 'revive' && temp.id === revive.id && !temp.finished) releaseTemp();
  }

  // ---------- 換上來的單字 ----------
  function enterTemp(role, id, word, until, extra = {}) {
    clearFog();
    temp = { id, role, shownAt: Date.now(), progressAt: Date.now(), lit: 0, until, finished: false, ...extra };
    game.holdWord(word);
    if (temp.kind === 'fog') picture.show(word.word);
    clearTimeout(statusTimer);
    wordStatus.textContent = role === 'defend' ? `${verb()}完這個短字就能擋下` : role === 'area' ? `${verb()}完這個字，才不會受傷`
      : role === 'revive' ? `${verb()}完這個短字就站起來` : `${verb()}完這個短字幫忙救人`;
    bufferUntil = Date.now() + config.SWITCH_BUFFER_MS;
  }

  function clearFog() {
    currentWordBox.classList.remove('boss-fog');
    picture.show('');
  }

  function releaseTemp() {
    if (!temp) return;
    temp = null;
    clearFog();
    game.releaseWord();
    bufferUntil = Date.now() + config.SWITCH_BUFFER_MS;
    // 13. 「時間到，換回自己的字」這類說明不要一直留著。
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      if (!temp && mode === 'joined' && phase === 'playing') wordStatus.textContent = fighterText();
    }, STATUS_MS);
  }
  const fighterText = () => (state.me.down ? `倒下了：${verb()}字不會扣魔王血，${verb()}對 ${state.me.down.reviveLeft} 個字就復活` : `照著上面的英文單字${verb()}，每個字母都會打到魔王`);

  function releaseLater(id, delay) {
    setTimeout(() => {
      if (temp?.id !== id) return;
      releaseTemp();
      render();
    }, delay);
  }

  // 這台電腦現在該救誰：被瞄準的人和倒下的人都在時，照服務分的組；沒有就回 null。
  const nextGhost = () => state.ghosts.find(ghost => ghost.need && !ghost.iHelped && !answered.has(ghost.id));
  function rescueTarget() {
    const { aim, me } = state;
    if (me.down) return null;
    const open = aim && !aim.mine && aim.need && !aim.iHelped && !answered.has(aim.id) && Date.now() <= aimEnd;
    const ghost = nextGhost();
    if (open && (me.duty !== 'ghost' || !ghost)) return { aim };
    return ghost ? { ghost } : null;
  }

  // Enter 只救畫面上寫的那一個。
  function rescue() {
    const { me } = state;
    if (me.down || temp) return;
    const target = alertNow()?.[3];
    if (!target) return;
    if (target.aim) enterTemp('rescue', target.aim.id, target.aim.word, aimEnd, { name: target.aim.name });
    else enterTemp('save', target.ghost.id, target.ghost.word, Date.now() + me.defendMs, { name: target.ghost.name });
    render();
  }

  const shieldReady = () => Boolean(state.area && state.me.canShield && !state.shield.used);
  function castShield() {
    if (mode !== 'joined' || phase !== 'playing' || !shieldReady()) return;
    tell('shield', { conn, round, area: state.area.id });
  }

  // ---------- 時間到的檢查 ----------
  function watch() {
    const silent = Date.now() - heardAt;
    if (silent > config.GIVE_UP_SECONDS * 1000) return drop(trial || !RECORD_URL ? '連不上老師的電腦，先改成自己練習。' : '連不上老師的電腦，先改成自己練習。打的字還是會照平常存起來。');
    // SSE 太久沒消息就改成每秒問一次。服務重開過的話，問到的會是「不認得」，就重新進場。
    if (Date.now() - streamAt > config.RECONNECT_SECONDS * 1000) polling = true;
    if (polling && Date.now() - askedAt >= POLL_MS) ask();
    if (polling && !joining && Date.now() - streamTryAt > STREAM_RETRY_MS) listen();
    if (silent > (config.RECONNECT_SECONDS + 1) * 1000) show('boss-net', true);
    if (temp && !temp.finished) {
      if (temp.kind === 'fog') fog();
      if (Date.now() > temp.until) {
        releaseTemp();
        wordStatus.textContent = '時間到，換回自己的字';
      }
    }
    if (phase === 'playing') render();
  }

  // 黑霧：英文先給看幾秒再蓋住；卡住幾秒就露出下一個字母。
  function fog() {
    const lit = currentWordBox.querySelectorAll('.correct').length;
    if (lit !== temp.lit) Object.assign(temp, { lit, progressAt: Date.now() });
    const hideAt = temp.shownAt + config.FOG_SHOW_SECONDS * 1000;
    if (Date.now() < hideAt) return;
    currentWordBox.classList.add('boss-fog');
    if (Date.now() - Math.max(temp.progressAt, hideAt) < config.FOG_STUCK_SECONDS * 1000) return;
    currentWordBox.children[lit]?.classList.add('peek');
    temp.progressAt = Date.now();
  }

  // ---------- 離開 ----------
  function drop(why) {
    if (mode === 'off') return;
    mode = 'off';
    timers.forEach(clearInterval);
    stream?.close();
    stream = null;
    polling = joinLost = false;
    releaseTemp();
    clearTimeout(statusTimer);
    closeIntro();
    show('boss-ime', false);
    game.lockControls(false);
    phase = '';
    round = 0;
    state = null;
    raid?.reset();
    document.body.classList.remove('boss-on', 'boss-playing');
    arenaBox.classList.remove('boss-aimed', 'boss-call', 'boss-stunned', 'boss-fire', 'boss-ice', 'boss-dark', 'boss-ghost', 'boss-enraged');
    for (const id of ['boss-choice', 'boss-lobby', 'boss-over', 'boss-top', 'boss-alert', 'boss-trial', 'boss-net', 'boss-doom']) show(id, false);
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
    showLoginNote();
    window.scrollTo(0, 0);
  }

  function leave() {
    if (mode === 'joined') tell('leave', { conn });
    drop('');
  }

  // ---------- 顯示 ----------
  const secondsLeft = at => Math.max(0, Math.ceil((at - Date.now()) / 1000));
  const fresh = () => notice && Date.now() < notice.until;

  function speedText(correct) {
    const time = state.me.activeMs / 1000;
    return `每秒打對 ${(time >= 1 ? correct / time : 0).toFixed(1)} 個字母`;
  }

  const verb = () => (document.body.classList.contains('hand-on') ? '寫' : '打'); // 說法跟著輸入方式換
  const said = text => text.replace('打完', `${verb()}完`);
  // 提示裡救人要按什麼：手寫時是寫字格旁邊的「救人」按鈕。
  const helpKey = () => (document.body.classList.contains('hand-on') ? '「救人」' : ' Enter ');

  // 單字旁邊的大提示：回傳 [顏色, 大字, 小字, 按 Enter 會救誰]。
  function alertNow() {
    const { aim, area, me } = state;
    const people = (need, helped) => `再 ${Math.max(1, need - helped)} 個人打完就`;
    if (temp && !temp.finished) {
      const left = `剩 ${secondsLeft(temp.until)} 秒`;
      if (temp.role === 'defend') return ['danger', `魔王瞄準你！快${verb()}完這個字`, left];
      if (temp.role === 'area') return [temp.kind, said(KINDS[temp.kind].now), left];
      if (temp.role === 'revive') return ['ghost', `你倒下了！${verb()}完短字就站起來`, ''];
      if (temp.role === 'rescue') return ['call', `去救 ${named(temp.name)}！${verb()}完這個字`, `${left}　${aim ? `${people(aim.need, aim.helped)}救到` : ''}`];
      const ghost = state.ghosts.find(item => item.id === temp.id);
      return ['call', `去扶 ${named(temp.name)}起來！${verb()}完這個字`, `${left}　${ghost ? `${people(ghost.need, ghost.helped)}復活` : ''}`];
    }
    if (aim?.mine) {
      return answered.has(aim.id) ? ['good', `${verb()}完了！`, '擋住魔王！'] : ['danger', '時間到了！', '結果馬上出來…'];
    }
    if (me.down) {
      const saved = me.down.helped ? `同學正在救你（${me.down.helped} / ${me.down.need} 人）` : me.down.need ? `同學按${helpKey()}也能救你` : '';
      return ['ghost', `你倒下了！再${verb()}對 ${me.down.reviveLeft} 個字就復活`, saved];
    }
    if (area) {
      const kind = KINDS[area.kind];
      const hint = typeof kind.hint === 'function' ? kind.hint(area.word.word.split('(')[0].trim().length) : kind.hint;
      if (area.state === 'warn') return [area.kind, `${kind.warn} ${Math.ceil(area.warnMs / 1000)}`, said(hint)];
      if (area.iDone || answered.has(area.id)) return ['good', `${verb()}完了！你不會受傷`, '等其他同學完成…'];
      return [area.kind, `${kind.name}！時間到了`, '結果馬上出來…'];
    }
    const target = rescueTarget();
    if (target?.aim) {
      return ['call', `魔王鎖定 ${named(aim.name)}！按${helpKey()}去救`, `剩 ${secondsLeft(aimEnd)} 秒　${people(aim.need, aim.helped)}救到`, target];
    }
    const fallen = target && `${named(target.ghost.name)}倒下了！按${helpKey()}去救`;
    if (target && (aim || !fresh())) return ['call', fallen, `${people(target.ghost.need, target.ghost.helped)}復活`, target];
    if (aim) {
      if (answered.has(aim.id) || aim.iHelped) return ['call', '你的救援完成了！', `${named(aim.name)}　${people(aim.need, aim.helped)}救到`];
      return ['call', `魔王鎖定 ${named(aim.name)}！`, ''];
    }
    // 魔王不暈了，就不再寫傷害加倍。剛發生的事還在大字上時，要救人的話寫在小字。
    if (fresh()) return [notice.tone, notice.main, fallen ?? (notice.stunOnly && !state.stunned ? '' : notice.sub ?? ''), target];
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
    show('boss-trial', phase === 'playing' && trial);
    if (phase === 'lobby') renderLobby();
    if (phase === 'over') show('boss-over-wait', !trial);
    if (phase === 'over') show('boss-again', trial);
    if (phase !== 'playing') return;

    say('boss-me', `你是 ${me.number} 號`);
    find('boss-bar').style.width = `${state.bossHp / state.bossMax * 100}%`;
    say('boss-hp-text', `${state.bossHp} / ${state.bossMax}`);
    const left = Math.ceil(state.leftMs / 1000);
    say('boss-time', `剩 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    say('boss-shield-state', state.shield.used ? '護盾已用' : state.classBonus.shields ? '護盾 1 次' : '');

    const hearts = find('player-hp');
    if (hearts.children.length !== me.maxHp || hearts.querySelectorAll('.full').length !== me.hp) {
      hearts.replaceChildren(...Array.from({ length: me.maxHp }, (_, n) => {
        const heart = document.createElement('i');
        heart.className = n < me.hp ? 'full' : '';
        return heart;
      }));
    }
    hearts.setAttribute('aria-label', `血量 ${me.hp} / ${me.maxHp}`);
    find('combo').textContent = run > 1 ? `連擊 ${run}` : '';

    const alert = alertNow();
    const box = find('boss-alert');
    box.className = alert ? alert[0] : 'quiet';
    // 內容沒變就不重寫，螢幕報讀才不會一直重念。
    say('boss-alert-main', alert?.[1] ?? '');
    say('boss-alert-sub', alert?.[2] ?? '');
    show('boss-shield', shieldReady());
    say('boss-shield', document.body.classList.contains('touch-on') ? '點這裡開護盾' : `開護盾（按 ${config.SHIELD_KEY}）`);
    document.body.classList.toggle('boss-can-help', Boolean(alert?.[3])); // 有人可以救時，觸控鍵盤的「Enter 救人」才亮起來

    const doom = find('boss-doom');
    doom.hidden = !state.doomMs;
    if (state.doomMs) {
      const seconds = Math.ceil(state.doomMs / 1000), act = me.down ? `快${verb()}字站起來` : document.body.classList.contains('hand-on') ? '按「救人」' : '按 Enter 救人';
      say('boss-doom', state.present > 2 ? `過半的人倒下了！${seconds} 秒內沒救回來就輸了　${act}`
        : `${me.down ? '你' : '同學'}倒下了！${seconds} 秒內要站起來，不然就輸了　${act}`);
    }

    const { aim, area } = state;
    const dodging = area && !me.down && !area.iDone && !answered.has(area.id);
    for (const [name, on] of [
      ['boss-aimed', Boolean(aim?.mine) && !answered.has(aim.id)],
      ['boss-call', Boolean(aim && !aim.mine) || Boolean(alert?.[3]) || temp?.role === 'save'],
      ['boss-stunned', state.stunned],
      ['boss-fire', dodging && area.kind === 'fire'],
      ['boss-ice', dodging && area.kind === 'ice'],
      ['boss-dark', dodging && area.kind === 'fog'],
      ['boss-ghost', Boolean(me.down)],
      ['boss-enraged', state.enraged],
    ]) arenaBox.classList.toggle(name, on);
    const sprite = state.enraged ? '@boss-rage' : '@boss';
    if (sprite !== bossShown) view.show(bossShown = sprite);
    raid.update(state, me.slot);
    say('boss-mood', state.stunned ? '★ 暈了！傷害 2 倍 ★' : state.enraged ? '狂暴！' : `大魔王　第 ${state.level} 級`);
    say('boss-speed', speedText(counts.correct));
    find('boss-aimme').disabled = me.forced;
    say('boss-trial-note', me.forced ? '試玩專用：下一次會瞄準你' : '試玩專用');
  }

  // 這一場的徽章和作答時間（照服務送來的設定寫，不寫死）。
  function perksText() {
    const { setting, me } = state;
    return `目前選的是「${setting.styleName}」、「${setting.tensionName}」：「打完不同字」的徽章每個多 ${setting.attack}% 攻擊力；` +
      `「連續沒打錯」的徽章每個多 ${setting.heartHp} 顆愛心${setting.heartAttack ? `、${setting.heartAttack}% 攻擊力` : ''}；` +
      `「年級單字全部打完」的徽章可以開護盾${setting.shieldStuns ? '，魔王還會暈一下' : ''}。` +
      `被瞄準有 ${me.defendSeconds} 秒，火焰、冰凍、黑霧有 ${me.areaSeconds} 秒（黑霧多幾秒，等級越高越短）。`;
  }

  function renderLobby() {
    const { me } = state;
    say('boss-lobby-title', `等待開始（你是 ${me.number} 號）`);
    say('boss-who', `已經有 ${state.humans.length} 個人進場`);
    say('boss-power', `你有 ${me.maxHp} 顆愛心${me.attack > 0 ? '，打字傷害比較高' : ''}${me.canShield ? '，可以開護盾' : ''}。`);
    if (trial) say('boss-perks', perksText());
    show('boss-settings', trial);
    show('boss-start', trial);
    show('boss-wait', !trial);
  }

  // ---------- 代替單人對戰的物件 ----------
  function count(right) {
    if (right) counts.correct += 1;
    else counts.wrong += 1;
    counts.recent = (counts.recent + (right ? '1' : '0')).slice(-config.RECENT_LETTERS);
    run = right ? run + 1 : 0;
    counts.streak = Math.max(counts.streak, run);
  }

  const shake = (frames, still, duration) => find('boss-sprite').animate(calm.matches ? [still, still] : frames, { duration });

  const fighter = {
    meet() {},
    isOver: () => false,
    clean: () => false,
    hp: () => state.me.hp,
    hit() {
      count(true);
      find('combo').textContent = run > 1 ? `連擊 ${run}` : '';
      if (state.me.down) return ''; // 倒下的人打不到魔王
      effects.play(EFFECTS[run % EFFECTS.length], find('player-sprite'), find('boss-sprite'), 0.9);
      shake([{ transform: 'none', filter: 'none' }, { transform: 'translateX(8px)', filter: 'brightness(1.7)', offset: 0.5 }, { transform: 'none', filter: 'none' }],
        { filter: 'brightness(1.5)' }, 220);
      return '';
    },
    miss() {
      count(false);
      // 一個字按錯幾次都只算打錯一個字；換上來的字和原本的字分開記。
      if (!(temp ? temp.slipped : slipped)) counts.missed += 1;
      if (temp) temp.slipped = true;
      else slipped = true;
      find('combo').textContent = '';
      if (!state.me.down) shake([{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { transform: 'scale(1.05)' }, 180);
      return false;
    },
  };

  // ---------- 按鈕 ----------
  press('boss-join', () => join());
  press('boss-solo', leave);
  press('boss-back', choose);
  press('boss-lobby-solo', leave);
  press('boss-over-solo', leave);
  press('boss-shield', castShield);
  // 下面三個只有試玩版看得到：試玩的這台電腦就是老師電腦。
  press('boss-start', () => {
    find('boss-start').disabled = true;
    tell('teacher/start', { round, bots: Number(find('boss-bots').value), speed: find('boss-bot-speed').value,
      level: Number(find('boss-level').value), scale: find('boss-scale').value,
      style: find('boss-style').value, tension: find('boss-tension').value });
    setTimeout(() => { find('boss-start').disabled = false; }, 2000);
  });
  press('boss-again', () => tell('teacher/again', { round }));
  press('boss-aimme', () => tell('teacher/aimme', { conn, round }));
  function settingNote() {
    say('boss-setting-note', ['style', 'tension'].map(name => config.choices[name].find(item => item.key === find(`boss-${name}`).value)?.note ?? '').join(''));
  }
  for (const select of document.querySelectorAll('#boss-settings select')) select.addEventListener('change', () => {
    select.blur();
    if (select.id !== 'boss-style' && select.id !== 'boss-tension') return;
    settingNote();
    tell('teacher/pick', { style: find('boss-style').value, tension: find('boss-tension').value });
  });

  // 分頁裡只暫存一個隨機代號，讓服務認得出是同一台；關掉分頁就消失。
  function tabToken() {
    const random = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
    try {
      const saved = sessionStorage.getItem('typing-boss-token');
      if (saved) return saved;
      sessionStorage.setItem('typing-boss-token', random);
    } catch { /* 瀏覽器不讓網頁存東西時，重新整理後要等 10 秒 */ }
    return random;
  }

  // ---------- 給 game.js 的接點 ----------
  return {
    // 登入後先選模式；回傳 true 代表先不要出題。
    login(fiveDigits) {
      seat = fiveDigits;
      token = tabToken();
      choose();
      if (trial) find('record-status').textContent = '試玩版：打的字不會存成績。';
      else if (!RECORD_URL) find('record-status').textContent = '這次打的字不會存成績。';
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
      // 規則卡開著時，任何鍵都只用來關掉它。
      if (!find('boss-intro').hidden) {
        event.preventDefault();
        closeIntro();
        return true;
      }
      // 中文輸入法開著：鍵盤送來的是組字，不是英文字母。
      if (event.isComposing || event.keyCode === 229 || event.key === 'Process' || (event.key.length === 1 && event.key.charCodeAt(0) > 127)) {
        show('boss-ime', true);
        return true;
      }
      if (/^[a-z]$/i.test(event.key)) show('boss-ime', false);
      if (event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) rescue();
        return true;
      }
      if (event.key === config.SHIELD_KEY) {
        event.preventDefault();
        if (!event.repeat) castShield();
        return true;
      }
      return Boolean(temp?.finished);
    },
    forgive: () => mode === 'joined' && Date.now() < bufferUntil,
    // 手寫寫字格用：打大魔王時現在寫了也不會算（還沒開打、規則卡開著、剛打完正要換回原本的字）。
    blocked: () => mode !== 'off' && (mode !== 'joined' || phase !== 'playing' || !find('boss-intro').hidden || Boolean(temp?.finished)),
    hiding: () => temp?.kind === 'fog', // 黑霧：寫字格不能透露要寫哪個字母
    missText(expected) {
      if (mode !== 'joined' || phase !== 'playing') return null;
      return expected === ' ' ? '這裡是空格，要按空白鍵' : '字母不符，請依序輸入上方單字';
    },
    wordText: () => (mode !== 'joined' || phase !== 'playing' ? null : fighterText()),
    // 每打完一個字（包括換上來的字）都會呼叫這裡，順便數打完幾個字。
    doneText() {
      if (mode !== 'joined' || phase !== 'playing') return null;
      counts.words += 1;
      if (!temp) slipped = false;
      return temp ? `${verb()}完了！` : state.me.down ? `${verb()}完一個字！` : '魔王扣血了！';
    },
    tempDone() {
      if (!temp || temp.finished) return;
      temp.finished = true;
      answered.add(temp.id);
      counts.done = [...counts.done, { id: temp.id, took: Date.now() - temp.shownAt }].slice(-config.DONE_KEPT);
      send();
      releaseLater(temp.id, 500);
      render();
    },
    gradeChanged(grade) {
      if (mode === 'off') return false;
      if (mode === 'joined' && phase === 'lobby') tell('grade', { conn, grade });
      return true;
    },
    // 以前的進度讀好了（讀不到時只有這次打的字）：回報徽章。
    progressLoaded(value) {
      progress = value;
      sendBadges();
    },
  };
};
