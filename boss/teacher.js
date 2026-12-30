// 老師畫面：看誰進來了、按開始和結束；對戰中就是可以投影的大畫面。
// 這裡只拿得到座號。每個人打完、打錯幾個字平常不顯示（畫面可能投影），老師按了才看得到。
(() => {
  const find = id => document.getElementById(id);
  const SCALES = { lowest: '少很多', low: '少一點', normal: '標準', high: '多一點', highest: '多很多' };
  const NO_LEVEL_UP = ['lowest', 'low']; // 這兩段打贏不升級
  const KINDS = {
    fire: { name: '火焰', warn: '火焰要來了！', now: '火焰！' },
    ice: { name: '冰凍', warn: '冰凍要來了！', now: '冰凍！' },
    fog: { name: '黑霧', warn: '黑霧要來了！', now: '黑霧！' },
  };
  const AWARDS = { rescue: ['救援王', '次'], improve: ['進步最多', '分'], streak: ['最長連擊', '下'] };
  const NEWS_MS = 4000;

  let state = null, seenArea = 0, seenAim = '', news = null, wasPhase = '', advised = null, optionsKey = '';
  // filled：下拉選單已經照哪一班帶好了（null 是還沒）。prefilled：進準備畫面後預設放過了。
  // touched：老師自己動過。offline：剛斷過線。
  let filled = null, prefilled = false, touched = false, offline = false;
  // hadOnline：上一次有沒有學生在線。wanted：老師自己選的等級（混班時暫時選不到，之後要還給他）。
  let hadOnline = false, wanted = 0;
  // sending：正在送出的指令，這段時間按鈕都鎖住。problem：上一次沒成功的原因，改設定或成功後才清掉。
  let sending = '', problem = '', release = 0;
  const PICKS = ['level', 'scale', 'style', 'tension'];
  let endTimers = [];
  let eachOpen = false; // 有沒有打開「每個學生打幾個字」；換畫面就收起來
  // 名字結尾是數字時（假同學 1）後面接中文要空一格。
  const named = name => (/\d$/.test(name) ? `${name} ` : name);
  // 在場的真人和假同學分開寫。
  function headcount() {
    const bots = state.players.filter(player => player.bot).length;
    return bots ? `真人 ${state.present - bots} 個、假同學 ${bots} 個` : `在場 ${state.present} 人`;
  }
  const view = createSpriteView(find('boss'), 0);
  let shown = '';
  const raid = createRaid(find('raid'), find('raid-names'), { pixel: 3, boss: find('boss'), field(box) {
    const boss = find('boss').parentElement.getBoundingClientRect(); // 用外框量，魔王撲過來時隊形才不會跟著動
    return { left: 12, right: boss.left - box.left + boss.width * 0.12, top: 24, bottom: box.height - 14 };
  } });

  async function act(action, body) {
    const response = await fetch(`api/teacher/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(3000) });
    return response.json();
  }
  const press = (id, action) => find(id).addEventListener('click', event => {
    event.currentTarget.blur();
    action();
  });
  const say = (id, text) => { if (find(id).textContent !== text) find(id).textContent = text; };
  const clock = ms => `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;
  const seconds = ms => Math.ceil(ms / 1000);

  function options(select, values, value) {
    select.replaceChildren(...values.map(([key, label]) => new Option(label, key)));
    select.value = value;
  }

  // 讓學生的等待畫面照現在選的方向和緊張程度寫（真正定案的是按「開始」那一刻送出的值）。
  // 一次送一個、每次都送（重複送沒有影響）：同時送兩個，後改的可能先到；
  // 只在「和服務不同」時才送的話，連改兩次會比到舊狀態而漏掉最後一次。兩種都會讓學生畫面停在舊設定。
  let picking = Promise.resolve();
  const pick = () => {
    const chosen = { style: find('style').value, tension: find('tension').value };
    picking = picking.then(() => act('pick', chosen)).catch(() => {});
  };

  // 徽章和秒數的詳細說明（收合著，老師要看再點開）。
  function detail() {
    const { setting, answer } = state;
    // 等級越高秒數越短；照現在選的等級寫。
    const level = Number(find('level').value) || 1;
    const time = base => Math.max(answer.least, base - (level - 1) * answer.cut);
    say('detail-text', `「打完不同字」的徽章每個多 ${setting.attack}% 攻擊力；「連續沒打錯」的徽章每個多 ${setting.heartHp} 顆愛心${setting.heartAttack ? `、${setting.heartAttack}% 攻擊力` : ''}；` +
      `「年級單字全部打完」的徽章可以開護盾${setting.shieldStuns ? '，魔王還會暈一下' : ''}。第 ${level} 級被瞄準有 ${time(setting.defend)} 秒，火焰、冰凍有 ${time(setting.area)} 秒，黑霧有 ${time(setting.area) + answer.fogExtra} 秒。等級越高，秒數越短。`);
  }

  function notes() {
    for (const id of ['style', 'tension']) say(`${id}-note`, state.choices[id].find(item => item.key === find(id).value)?.note ?? '');
    say('scale-note', advised && advised.code === state.classCode ? `${advised.code} 班上一場建議選「${SCALES[advised.scale]}」。` : '打字慢往少選，快往多選。');
  }

  // 帶出這一班上次選的；沒有紀錄、混班時用預設。
  function fill(saved) {
    const want = saved ?? { ...state.defaults, level: state.mode === 'class' && !state.auto ? state.unlocked : 1 };
    for (const id of ['scale', 'style', 'tension']) find(id).value = want[id];
    find('level').value = Math.min(want.level, state.unlocked);
    touched = false;
    wanted = 0;
    pick();
  }

  function lobby() {
    const { players } = state;
    for (const id of ['style', 'tension']) {
      if (!find(id).options.length) options(find(id), state.choices[id].map(item => [item.key, item.name]), state.defaults[id]);
    }
    const key = `${state.unlocked}/${state.botsMax}/${state.mode}`;
    if (key !== optionsKey) {
      optionsKey = key;
      const level = wanted || Number(find('level').value);
      options(find('level'), Array.from({ length: state.unlocked }, (_, i) => [i + 1, `第 ${i + 1} 級`]),
        level && level <= state.unlocked ? level : state.unlocked);
      const bots = find('bots').value;
      options(find('bots'), Array.from({ length: state.botsMax + 1 }, (_, i) => [i, `${i} 個`]), bots || state.botsDefault);
    }
    // 還沒有人進場時先放預設；之後換班才重新帶出。老師在有人進來之前先選好的，不蓋掉。
    const { code, saved } = state.memory;
    const online = players.some(player => !player.bot && player.online);
    // 上一班全部離開的那一刻，才重新開放自動帶入；之後老師先替下一班調好的，一樣不蓋掉。
    if (hadOnline && !online) { filled = null; touched = false; wanted = 0; }
    hadOnline = online;
    if (!prefilled && !touched) { prefilled = true; fill(null); }
    if (online && code !== filled) {
      if (!touched) fill(saved);
      filled = code;
    }
    notes();
    detail();
    const urls = find('urls');
    if (urls.textContent !== state.urls.join('')) {
      urls.replaceChildren(...state.urls.map(url => {
        const line = document.createElement('p');
        line.textContent = url;
        return line;
      }));
      find('urls').classList.toggle('two', state.urls.length > 1);
    }
    say('join-title', state.auto ? '每台電腦都打開這個網址，會自己登入和打字' : '學生打開這個網址');
    say('url-note', [state.auto && '想自己打的那一台，網址去掉最後的 auto。', state.urls[0]?.includes('127.0.0.1') && '目前只有這台電腦打得開。',
      state.busyPorts.length && `連接埠 ${state.busyPorts.join('、')} 被別的程式用著，這次少一個網址。`].filter(Boolean).join(''));
    const humans = players.filter(player => !player.bot);
    const others = humans.filter(player => player.online && odd(player)).length;
    say('who-title', `已進場 ${humans.filter(player => player.online).length} 人`);
    const list = find('who');
    const signature = JSON.stringify(humans.map(player => [seatOf(player), player.online, player.polling, slow(player)]));
    if (list.dataset.signature !== signature) {
      list.dataset.signature = signature;
      list.replaceChildren(...humans.map(player => {
        const item = document.createElement('li');
        item.textContent = player.online ? seatOf(player) : `${seatOf(player)}（斷線）`;
        item.className = !player.online ? 'gone' : odd(player) ? 'odd' : player.polling ? 'spare' : '';
        if (player.online) {
          const small = document.createElement('small');
          small.textContent = `${player.polling ? '備用 ' : ''}${slow(player)}`;
          item.append(' ', small);
        }
        return item;
      }));
    }
    say('link-note', humans.length ? `座號後面是連線來回要幾秒，1 秒以內都算順。${humans.some(player => player.online && player.polling) ? '寫「備用」的電腦改成每秒問一次，一樣可以玩，只是畫面慢一點點。' : ''}` : '');
    const nobody = !humans.some(player => player.online);
    find('start').disabled = nobody || Boolean(sending);
    say('hint', problem || state.levelNote || (nobody ? '等學生進場，有人進來就能按開始。'
      : others ? `有 ${others} 個人不是 ${state.classCode} 班，請看一下座號有沒有打錯（重新整理網頁可以重打）。這樣開始的話，不會帶出、也不會記下這一班的設定。` : ''));
  }

  const slow = player => (player.delay >= 0 ? `${(player.delay / 1000).toFixed(2)} 秒` : '…');

  // 對戰中的連線情況，一句話講完。
  function linkText() {
    const humans = state.players.filter(player => !player.bot), online = humans.filter(player => player.online);
    const seats = list => list.map(player => `${player.number} 號`).join('、');
    const gone = humans.filter(player => !player.online), spare = online.filter(player => player.polling);
    const worst = Math.max(...online.map(player => player.delay));
    return [`連線 ${online.length} 台`, worst >= 0 && `最慢 ${(worst / 1000).toFixed(2)} 秒`, spare.length && `備用連線：${seats(spare)}`,
      gone.length && `斷線：${seats(gone)}`].filter(Boolean).join('　');
  }

  // 對戰中大字要寫什麼：回傳 [顏色, 大字, 小字]。
  function alertNow() {
    const { aim, area } = state;
    if (area) {
      const kind = KINDS[area.kind];
      if (area.state === 'warn') return [area.kind, `${kind.warn} ${seconds(area.warnMs)}`, '全班準備打換上來的字'];
      return [area.kind, `${kind.now} 剩 ${seconds(area.leftMs)} 秒`, `打完 ${area.done} / ${area.total} 人`];
    }
    if (aim) return ['danger', `魔王鎖定 ${named(aim.name)}！`, aim.need ? `按 Enter 去救！再 ${Math.max(1, aim.need - aim.helped)} 個人打完就擋下　剩 ${seconds(aim.leftMs)} 秒` : `剩 ${seconds(aim.leftMs)} 秒`];
    if (news && Date.now() < news.until) return [news.tone, news.main, news.sub];
    if (state.stunned) return ['good', '魔王暈了！', '全班傷害加倍'];
    if (state.enraged) return ['danger', '魔王狂暴了！', '攻擊變快，全班傷害也提高'];
    return ['info', '全班一起打！', '打對字母，魔王就扣血'];
  }

  function noteNews() {
    const { lastArea } = state;
    if (lastArea && lastArea.id > seenArea) {
      seenArea = lastArea.id;
      const name = KINDS[lastArea.kind].name;
      const text = lastArea.outcome === 'shielded' ? ['good', `護盾擋下${name}！`, state.stunned ? '全班都沒有受傷，魔王也暈了' : '全班都沒有受傷']
        : lastArea.passed ? ['good', `${name}結束`, '八成以上的人打完了'] : ['danger', `${name}結束`, '打完的人不到八成，沒打完的扣 2 顆愛心'];
      news = { tone: text[0], main: text[1], sub: text[2], until: Date.now() + NEWS_MS };
    }
  }

  function playing() {
    say('hp', `${state.bossHp} / ${state.bossMax}`);
    find('bar').style.width = `${state.bossHp / state.bossMax * 100}%`;
    say('time', clock(state.leftMs));
    const sprite = state.enraged ? '@boss-rage' : '@boss';
    if (sprite !== shown) view.show(shown = sprite);
    raid.update(state);
    noteNews();
    const [tone, main, sub] = alertNow();
    find('alert').className = tone;
    say('alert-main', main);
    say('alert-sub', sub);
    say('mood', state.stunned ? '★ 暈了！傷害 2 倍 ★' : state.enraged ? '狂暴！' : '大魔王');
    find('boss').classList.toggle('stunned', state.stunned);
    find('playing').classList.toggle('enraged', state.enraged);
    say('down', state.downCount ? `倒下 ${state.downCount} 人（${headcount()}）` : headcount());
    find('doom').hidden = !state.doomMs;
    if (state.doomMs) {
      say('doom', state.present > 2 ? `過半倒下！剩 ${seconds(state.doomMs)} 秒，快打字復活、按 Enter 救人` : `有人倒下！剩 ${seconds(state.doomMs)} 秒，快打字站起來`);
    }
    say('shield-info', state.shield.used ? `護盾已經用過（${named(state.shield.name)}開的）` : state.classBonus.shields ? `全班護盾還沒用（${state.classBonus.shields} 人可以開）` : '');
    say('playing-info', problem || `${state.classCode} 班　第 ${state.level} 級　魔王血量：${SCALES[state.scale]}　徽章：${state.setting.styleName}　緊張程度：${state.setting.tensionName}`);
    say('link-info', linkText());
  }

  // 班級和大家不同的人，座號寫完整，老師才找得到是誰。
  const odd = player => Boolean(state.classCode) && player.code !== state.classCode;
  const seatOf = player => `${odd(player) ? `${player.code} 班 ` : ''}${player.number} 號`;

  function each() {
    const open = eachOpen && state.phase !== 'lobby';
    find('each').hidden = !open;
    document.body.classList.toggle('each-on', open);
    for (const button of document.querySelectorAll('.each-open')) {
      const label = open ? '收起每個學生的數字' : '看每個學生打幾個字';
      if (button.textContent !== label) button.textContent = label;
    }
    if (!open) return;
    const humans = state.players.filter(player => !player.bot);
    const list = find('each-list');
    const signature = JSON.stringify(humans.map(player => [seatOf(player), player.online, Boolean(player.down) && state.phase === 'playing', player.words, player.missed]));
    if (list.dataset.signature === signature) return;
    list.dataset.signature = signature;
    list.replaceChildren(...humans.map(player => {
      const item = document.createElement('li'), name = document.createElement('b');
      name.textContent = `${seatOf(player)}${!player.online ? '（斷線）' : player.down && state.phase === 'playing' ? '（倒下）' : ''}`;
      item.classList.toggle('gone', !player.online);
      item.append(name, `打完 ${player.words} 個、打錯 ${player.missed} 個`);
      return item;
    }));
  }

  function over() {
    const { outcome, reason, result } = state;
    say('over-title', outcome === 'win' ? '打贏了！全班一起打倒大魔王' : outcome === 'stopped' ? '這一場提早結束' : '魔王贏了');
    find('over').className = outcome;
    say('over-text', outcome === 'win' ? '' : outcome === 'stopped' ? `魔王還剩 ${result.leftPercent}% 的血。`
      : `${reason !== 'down' ? '時間到了。' : result.few ? '倒下的人沒來得及站起來。' : '過半的人倒下，沒有及時救回來。'}魔王還剩 ${result.leftPercent}% 的血。`);
    const list = find('awards');
    const signature = JSON.stringify(result.awards);
    if (list.dataset.signature !== signature) {
      list.dataset.signature = signature;
      list.replaceChildren(...result.awards.map(award => {
        const item = document.createElement('li'), name = document.createElement('b');
        const [title, unit] = AWARDS[award.kind];
        name.textContent = title;
        item.append(name, `${award.seats.map(seat => `${seat} 號`).join('、')}　${award.kind === 'improve' ? `後半場正確率多 ${award.value} 分` : `${award.value} ${unit}`}`);
        return item;
      }));
    }
    say('speed-text', `${result.withBots ? '真人' : '全班'}平均每人每秒打對 ${result.speed} 個字母${result.withBots ? '（不含假同學）' : ''}${result.accuracy === null ? '' : `，全班正確率 ${result.accuracy}%`}。`);
    say('advice', result.advice.text);
    say('level-text', problem || state.levelNote || (result.levelUp && state.mode === 'class' ? `${state.classCode} 班開到第 ${result.levelUp} 級了。`
      : outcome === 'win' && NO_LEVEL_UP.includes(state.scale) ? `用「${SCALES[state.scale]}」打贏不會升級。` : ''));
    advised = { code: state.classCode, scale: result.advice.scale };
  }

  function render() {
    if (!state) return;
    const { phase } = state;
    for (const id of ['lobby', 'playing', 'over']) find(id).hidden = id !== phase;
    if (phase !== 'playing') disarmEnd();
    if (phase !== wasPhase) {
      unlock();
      problem = '';
      eachOpen = false;
      raid.reset();
      if (phase === 'lobby') { optionsKey = ''; filled = null; prefilled = false; touched = false; hadOnline = false; wanted = 0; }
      if (phase === 'playing') { seenArea = state.lastArea?.id ?? 0; news = null; }
      wasPhase = phase;
    }
    for (const id of ['end', 'again']) find(id).disabled = Boolean(sending);
    say('heading-info', `${state.auto ? '自動試打版（不存成績）' : state.mode === 'class' ? '全班版' : '試玩版（不存成績）'}${state.classCode ? `　${state.classCode} 班` : ''}`);
    find('save-note').hidden = phase !== 'lobby' || !state.save;
    if (phase === 'lobby') lobby();
    else if (phase === 'playing') playing();
    else over();
    each();
  }

  function unlock() {
    clearTimeout(release);
    sending = '';
  }
  // 開始、結束、再打一場：送出中不能再按；成功的話等新畫面送到（換頁就解鎖）。
  async function command(action, body) {
    if (sending) return;
    sending = action;
    problem = '';
    render();
    let reply = null;
    try { reply = await act(action, body); } catch { /* 下面當成沒送出去 */ }
    if (sending !== action) return; // 新畫面已經先到了
    if (reply?.ok) release = setTimeout(() => { unlock(); render(); }, 2000);
    else {
      unlock();
      problem = !reply ? '沒有送出去，請再按一次。'
        : reply.reason === 'level' ? '這一班還沒開到這一級，請改選低一點的級別。' : '沒有成功，請再按一次。';
    }
    render();
  }
  press('start', () => command('start', {
    round: state.round, bots: Number(find('bots').value), speed: find('speed').value,
    level: Number(find('level').value), scale: find('scale').value,
    style: find('style').value, tension: find('tension').value,
  }));
  // 結束要按兩個不同位置的按鈕，確認鈕出現 1 秒後才收點擊：習慣點兩下也不會誤按。
  function disarmEnd() {
    endTimers.forEach(clearTimeout);
    endTimers = [];
    find('end-confirm').hidden = true;
  }
  press('end', () => {
    if (sending || !find('end-confirm').hidden) return;
    eachOpen = false; // 確認鈕在魔王那一塊，先換回去才看得到
    render();
    const confirm = find('end-confirm');
    confirm.hidden = false;
    confirm.disabled = true;
    endTimers = [setTimeout(() => { confirm.disabled = false; }, 1000), setTimeout(disarmEnd, 6000)];
  });
  press('end-confirm', () => {
    disarmEnd();
    command('end', { round: state.round });
  });
  for (const button of document.querySelectorAll('.each-open')) button.addEventListener('click', () => {
    button.blur();
    eachOpen = !eachOpen;
    disarmEnd(); // 確認鈕會被這一塊蓋住，等於取消，要結束就再按一次
    render();
  });
  press('again', () => command('again', { round: state.round }));
  for (const select of document.querySelectorAll('select')) select.addEventListener('change', () => {
    select.blur();
    problem = '';
    if (PICKS.includes(select.id)) {
      touched = true;
      if (select.id === 'level') wanted = Number(select.value);
      notes();
      if (select.id === 'style' || select.id === 'tension') pick();
    }
    render();
  });

  const source = new EventSource('api/teacher/events');
  source.onmessage = event => {
    find('offline').hidden = true;
    state = JSON.parse(event.data).state;
    render();
    // 服務重開過的話，它只記得預設值，把現在選的再告訴它一次。
    if (offline && state.phase === 'lobby' && find('style').value) pick();
    offline = false;
  };
  source.onerror = () => { offline = true; find('offline').hidden = false; };
})();
