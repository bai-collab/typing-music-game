// 單字圖鑑與徽章：打對有圖的單字就收進圖鑑，還沒打過的只看得到黑影。
// 進度從老師的試算表讀回來，再加上這次打的字。

// 每個年級的單字；同一個字在同一年級重複時只算一次。
const wordsByGrade = Object.entries(WORD_LISTS).map(([grade, text]) =>
  [grade, [...new Map(text.trim().split('\n').map(line => line.trim().split('|')))]]);
const allWords = new Set(wordsByGrade.flatMap(([, list]) => list.map(([word]) => word)));

const countBadge = goal => ({ icon: String(goal), name: `打完 ${goal} 個不同的字`, goal, value: ({ done }) => done.size });
const streakBadge = goal => ({ icon: `連${goal}`, name: `連續 ${goal} 個字沒打錯`, goal, value: ({ best }) => best });
const BADGES = [
  { ...countBadge(1), name: '打完第一個字' },
  ...[10, 50, 100, 200].map(countBadge),
  { ...countBadge(allWords.size), name: `全部 ${allWords.size} 個字` },
  ...[10, 20, 50].map(streakBadge),
  ...wordsByGrade.map(([grade, list]) => (
    { icon: grade[0], name: `${grade}單字全部打完`, goal: list.length, value: ({ done }) => list.filter(([word]) => done.has(word)).length })),
];

const LOAD_TRIES = 3;
const LOAD_RETRY_DELAY = 5000;
const TOAST_TIME = 3500;

// onClose 會收到圖鑑打開的時刻。
function createAlbum(onClose) {
  const find = id => document.getElementById(id);
  const dialog = find('album'), note = find('album-note'), toast = find('toast');
  const progress = { done: new Set(), best: 0 };
  const cards = new Map();
  let earned = new Set();
  let ready = false; // 讀完以前的進度才宣布新徽章，免得重複恭喜
  let openedAt = 0, toastTimer;

  // 捲到看得見的圖才畫，一次全部畫完會卡住。
  const observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      drawSprite(target, target.dataset.word, angleOf(target.dataset.word, 0));
    }
  }, { root: dialog });

  function makeCard(word, meaning) {
    const card = document.createElement('figure');
    const canvas = document.createElement('canvas');
    const caption = document.createElement('figcaption');
    const name = document.createElement('b');
    canvas.width = SPRITE_W;
    canvas.height = SPRITE_H;
    canvas.dataset.word = word;
    canvas.setAttribute('aria-hidden', 'true');
    caption.append(name, meaning);
    card.append(canvas, caption);
    cards.set(word, { card, name });
    observer.observe(canvas);
    return card;
  }

  // 同一個字出現在好幾個年級時，圖放在最早出現的年級。
  const groups = wordsByGrade.map(([grade, list]) => {
    const mine = list.filter(([word]) => Object.hasOwn(SPRITES, word) && !cards.has(word));
    const title = document.createElement('h3');
    const grid = document.createElement('div');
    grid.className = 'album-grid';
    grid.append(...mine.map(([word, meaning]) => makeCard(word, meaning)));
    find('album-groups').append(title, grid);
    return { grade, title, words: mine.map(([word]) => word) };
  });

  const countDone = words => words.filter(word => progress.done.has(word)).length;

  function renderCount() {
    find('album-count').textContent = `${countDone([...cards.keys()])} / ${cards.size}`;
  }

  function render() {
    for (const [word, { card, name }] of cards) {
      const has = progress.done.has(word);
      card.classList.toggle('locked', !has);
      name.textContent = has ? word : '？';
    }
    for (const { grade, title, words } of groups) title.textContent = `${grade}　${countDone(words)} / ${words.length}`;
    find('badge-list').replaceChildren(...BADGES.map(badge => {
      const item = document.createElement('li');
      const icon = document.createElement('span');
      const state = document.createElement('small');
      const value = Math.min(badge.value(progress), badge.goal);
      icon.textContent = badge.icon;
      icon.setAttribute('aria-hidden', 'true');
      state.textContent = value < badge.goal ? `${value} / ${badge.goal}` : '已得到';
      item.classList.toggle('locked', value < badge.goal);
      item.append(icon, badge.name, state);
      return item;
    }));
  }

  // 更新畫面上的數字，回傳這次新得到的徽章。
  function update() {
    const now = new Set(BADGES.filter(badge => badge.value(progress) >= badge.goal));
    const fresh = [...now].filter(badge => !earned.has(badge));
    earned = now;
    renderCount();
    if (dialog.open) render();
    return fresh;
  }

  function announce(badges) {
    toast.textContent = `得到徽章：${badges.map(badge => badge.name).join('、')}`;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), TOAST_TIME);
  }

  // 回傳 true 代表讀到了，但這位學生還沒有任何紀錄。
  async function load(studentId, tries = LOAD_TRIES) {
    note.textContent = '正在讀取以前的進度…';
    let isFirstTime = false;
    try {
      const { words, bestStreak } = await loadProgress(studentId);
      for (const word of words) if (allWords.has(word)) progress.done.add(word);
      progress.best = Math.max(progress.best, bestStreak);
      isFirstTime = Boolean(RECORD_URL) && !words.length;
      note.textContent = '打完單字就能收進圖鑑；還沒打過的只看得到黑影。';
    } catch (error) {
      console.warn('讀不到圖鑑進度', error);
      if (tries > 1) {
        await new Promise(resolve => setTimeout(resolve, LOAD_RETRY_DELAY));
        return load(studentId, tries - 1);
      }
      note.textContent = '讀不到以前的進度，先顯示這次打的字。重新整理網頁可以再試一次。';
    }
    update();
    ready = true;
    return isFirstTime;
  }

  find('album-open').addEventListener('click', () => {
    openedAt = Date.now();
    render();
    dialog.showModal();
  });
  find('album-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    find('album-open').blur(); // 把焦點還給遊戲，才能直接打字
    onClose(openedAt);
  });
  renderCount();

  return {
    load,
    isOpen: () => dialog.open,
    // 完成一個字；回傳是不是第一次收進圖鑑。
    collect(word, streak) {
      const isNew = cards.has(word) && !progress.done.has(word);
      progress.done.add(word);
      progress.best = Math.max(progress.best, streak);
      const fresh = update();
      if (ready && fresh.length) announce(fresh);
      return ready && isNew;
    },
  };
}
