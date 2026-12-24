// 「我的房間」視窗：列出可以擺的東西、限制數量，並在擺設改變時通知要存檔。

const WORDS_PER_ITEM = 5; // 每打完幾個不同的字，可以多擺一個東西

// progress 是圖鑑的進度；onClose 會收到視窗打開的時刻；onSave 會收到最新的擺設。
function createRoomPanel(progress, onClose, onSave) {
  const find = id => document.getElementById(id);
  const dialog = find('room-dialog'), list = find('room-list'), openButton = find('room-open'), status = find('room-status');
  const meanings = new Map(wordsByGrade.flatMap(([, words]) => words));
  const cards = new Map(), badgeButtons = new Map();
  let openedAt = 0;
  let savedLayout = null; // 最後一次通知要存的擺設；還沒讀到以前的房間時是 null

  const limit = () => Math.min(Math.floor(progress.done.size / WORDS_PER_ITEM), ROOM_CELLS ** 2);
  const isEarned = badge => badge.value(progress) >= badge.goal;
  const room = createRoom(find('room'), find('room-wall'), refresh);

  // 捲到看得見的小圖才畫。
  const observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      drawSprite(target, target.dataset.word, angleOf(target.dataset.word, 0));
    }
  }, { root: list });

  function makeCard(word) {
    const card = document.createElement('button'), canvas = document.createElement('canvas');
    card.type = 'button';
    card.title = meanings.get(word);
    canvas.width = SPRITE_W;
    canvas.height = SPRITE_H;
    canvas.dataset.word = word;
    canvas.setAttribute('aria-hidden', 'true');
    card.append(canvas, word);
    card.addEventListener('click', () => room.take(word));
    observer.observe(canvas);
    cards.set(word, card);
    return card;
  }

  function makeBadge(badge) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = badge.name;
    button.addEventListener('click', () => room.toggleBadge(badge));
    badgeButtons.set(badge, button);
    return button;
  }

  // 打開視窗時補上這次新打完的字和新徽章；列表照單字表的順序排。
  function renderLists() {
    const words = [...allWords].filter(word => progress.done.has(word) && Object.hasOwn(SPRITES, word));
    const badges = BADGES.filter(isEarned);
    list.replaceChildren(...words.map(word => cards.get(word) ?? makeCard(word)));
    find('room-badges').replaceChildren(...badges.map(badge => badgeButtons.get(badge) ?? makeBadge(badge)));
    find('room-badge-note').textContent = badges.length ? '點一下掛到牆上，再點一下收回。' : '還沒有徽章。打完第一個字就會得到一個！';
    refresh();
  }

  function refresh() {
    if (savedLayout === null) return;
    const left = limit() - room.count(), selected = room.selected(), hand = room.hand();
    find('room-rule').textContent = `每打完 ${WORDS_PER_ITEM} 個不同的字，可以多擺 1 個。`;
    find('room-count').textContent = left > 0 ? `還可以擺 ${left} 個` : '現在不能再多擺了';
    for (const [word, card] of cards) {
      card.classList.toggle('placed', room.has(word));
      card.classList.toggle('active', word === hand || word === selected);
      card.disabled = left <= 0 && !room.has(word);
    }
    for (const [badge, button] of badgeButtons) button.classList.toggle('placed', room.hasBadge(badge));
    find('room-turn').hidden = find('room-back').hidden = !selected;
    const hint = find('room-hint');
    if (hand) hint.textContent = `拿著 ${hand}（${meanings.get(hand)}）：點地板上的格子放下`;
    else if (selected) hint.textContent = `選到 ${selected}（${meanings.get(selected)}）：點別的格子可以搬過去`;
    else if (left > 0) hint.textContent = '從「我的收藏」點一個東西，再點地板上的格子';
    else hint.textContent = room.count() ? '點房間裡的東西，可以搬動、轉方向或收回' : `打完 ${WORDS_PER_ITEM} 個不同的字，就能擺第一個東西`;

    const layout = JSON.stringify(room.layout());
    if (layout === savedLayout) return;
    savedLayout = layout;
    if (RECORD_URL) status.textContent = '擺好後按「回去打字」就會存起來。';
    onSave(room.layout());
  }

  openButton.addEventListener('click', () => {
    openedAt = Date.now();
    renderLists();
    dialog.showModal();
  });
  find('room-close').addEventListener('click', () => dialog.close());
  find('room-turn').addEventListener('click', () => room.turn());
  find('room-back').addEventListener('click', () => room.putBack());
  dialog.addEventListener('close', () => {
    openButton.blur(); // 把焦點還給遊戲，才能直接打字
    room.drop();
    onClose(openedAt);
    sendRoom();
  });

  return {
    // 收到讀回的進度。沒讀到以前的房間就不開放，免得把存好的蓋掉。
    load(saved) {
      if (!saved || saved.room === undefined) {
        openButton.textContent = '我的房間（讀不到，請重新整理）';
        return;
      }
      const { items = {}, badges = [] } = saved.room ?? {};
      const known = Object.entries(items).filter(([word]) => progress.done.has(word) && Object.hasOwn(SPRITES, word));
      room.fill(known, badges.map(icon => BADGES.find(badge => badge.icon === icon && isEarned(badge)) ?? null));
      savedLayout = JSON.stringify(room.layout());
      openButton.disabled = false;
    },
    showStatus(ok) {
      status.textContent = ok ? '房間存好了。' : '房間還沒存進去，會自動重試；請先不要關掉網頁。';
    },
  };
}
