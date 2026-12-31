const byId = id => document.getElementById(id);

// ---------- 單字練習 ----------
const vocabulary = Object.entries(WORD_LISTS).flatMap(([grade, text]) =>
  text.trim().split('\n').map(line => {
    const [word, meaning] = line.trim().split('|');
    // 括號是補充說明，只顯示、不用打：「dad (father)」打完 dad 就過關。
    const target = word.split('(')[0].trim();
    return { grade, word, target, meaning, occurrenceCount: 0, errorCount: 0, reviewsLeft: 0, reviewAt: 0 };
  }));

const currentWord = byId('current-word');
const wordStatus = byId('word-status');
const studentIdInput = byId('student-id');
const studentIdHelp = byId('student-id-help');
const gradeSelect = byId('grade-select');
const weightToggle = byId('weight-toggle');
const weightPanel = byId('weight-panel');

// 看圖鑑、佈置房間的時間不算進這個字的作答秒數。
const resume = openedAt => { wordStartedAt += Date.now() - Math.max(openedAt, wordStartedAt); };
const album = createAlbum(resume);
const roomPanel = createRoomPanel(album.progress, resume, room => queueRoom(studentId, room));
const showRoomStatus = roomPanel.showStatus;
const soloBattle = createBattle({ onRestart: () => nextWord(), playTone: frequency => playNote(frequency) });

const NEXT_WORD_DELAY = 650;
let gameStarted = false;
let studentId = '';
let activeWord;
let typedCount = 0;
let wordStartedAt;
let wrongKeys = 0;
let streak = 0; // 連續幾個字完全沒打錯

// ---------- 打大魔王的接點 ----------
// 只有教師電腦的服務會載入 boss/client.js；公開網頁沒有它，boss 是 null，下面的接點全部不起作用。
const boss = window.createBoss?.({ restart: restartWords, holdWord, releaseWord, lockControls, playTone: frequency => playNote(frequency) }) ?? null;
const battle = () => boss?.arena() ?? soloBattle; // 接點二：大魔王進行中換掉單人對戰，離開時換回來
let parked = null; // 接點三：暫時換成防禦單字時，打到一半的字收在這裡

// ---------- 手寫寫字格的接點 ----------
const handPad = createHandPad({
  now: () => ({ word: activeWord, index: typedCount, secret: Boolean(boss?.hiding()),
    ready: gameStarted && !battle().isOver() && !document.querySelector('dialog[open]') && !boss?.blocked() }),
  send: tapKey,
  changed: open => showTouchKeys(open),
  unclear: () => { wordStatus.textContent = `已完成 ${typedCount} / ${activeWord.target.length} 個字母`; }, // 蓋掉上次的「字母不符」，看不清楚不算錯
});
const verb = () => (document.body.classList.contains('hand-on') ? '寫' : '打'); // 畫面上的說法跟著輸入方式換

function restartWords() {
  clearTimeout(nextWordTimer);
  parked = null;
  nextWord();
  handPad.swapped(false);
}

// 接點三：換成臨時單字。
function holdWord({ grade, word }) {
  if (!parked) {
    clearTimeout(nextWordTimer);
    parked = { activeWord, typedCount, wrongKeys, wordStartedAt, heldAt: Date.now(),
      letters: [...currentWord.childNodes], meaning: byId('current-meaning').textContent };
  }
  showWord(vocabulary.find(item => item.grade === grade && item.word === word));
  handPad.swapped();
}

// 接點三：完整換回原本的字，已打對的字母、錯誤次數和已用時間都照舊。
function releaseWord() {
  if (!parked) return;
  clearTimeout(nextWordTimer);
  const { letters, meaning, heldAt, ...saved } = parked;
  parked = null;
  ({ activeWord, typedCount, wrongKeys, wordStartedAt } = saved);
  if (typedCount === activeWord.target.length) { nextWord(); return handPad.swapped(); } // 被打斷前剛好打完
  wordStartedAt += Date.now() - heldAt;
  currentWord.replaceChildren(...letters);
  byId('current-meaning').textContent = meaning;
  wordStatus.textContent = `回到剛才的字，繼續${verb()}`;
  handPad.reset();
  handPad.swapped();
}

// 接點四：對戰中鎖住年級，關閉並停用圖鑑和房間視窗。
function lockControls(on) {
  gradeSelect.disabled = on;
  for (const id of ['album-open', 'room-open']) byId(id).inert = on;
  if (on) for (const id of ['album', 'room-dialog']) if (byId(id).open) byId(id).close();
}

// 選字規則：練過越少次的字越先出現；打錯的字隔 3 到 5 個字再複習，最多複習 2 次就回到平常的順序。
// 複習時又打錯也不會再加，所以不會一直卡在同一個字。
const MAX_REVIEWS = 2;
let turn = 0;           // 出到第幾個字
let isReview = false;   // 現在這個字是不是複習
let previousWord = null; // 同一個字不會連續出現
const nextReviewAt = () => turn + 4 + Math.floor(Math.random() * 3); // 中間隔 3、4 或 5 個別的字

// 同一個字打一次，不管按錯幾個鍵都只算錯一次。
function markMistake(item) {
  item.errorCount += 1;
  if (isReview) return;
  item.reviewsLeft = MAX_REVIEWS;
  item.reviewAt = nextReviewAt();
}

function matchingWords() {
  const grade = gradeSelect.value;
  return vocabulary.filter(item => grade === 'all' || item.grade === grade);
}

function pickWord(items) {
  const others = items.filter(item => item !== previousWord);
  const due = others.filter(item => item.reviewsLeft && item.reviewAt <= turn).sort((a, b) => a.reviewAt - b.reviewAt);
  if (due.length) return due[0];
  const waiting = others.filter(item => !item.reviewsLeft);
  const pool = waiting.length ? waiting : others.length ? others : items;
  const fewest = Math.min(...pool.map(item => item.occurrenceCount));
  const candidates = pool.filter(item => item.occurrenceCount === fewest);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function orderText(item) {
  if (!item.reviewsLeft) return `練過 ${item.occurrenceCount} 次，越少越先`;
  const wait = item.reviewAt - turn - 1;
  return wait > 0 ? `再打 ${wait} 個字後複習` : '快要複習';
}

function renderWeights() {
  if (weightPanel.classList.contains('hidden')) return;
  const rows = matchingWords().sort((a, b) => Boolean(b.reviewsLeft) - Boolean(a.reviewsLeft)
    || a.reviewAt * Boolean(a.reviewsLeft) - b.reviewAt * Boolean(b.reviewsLeft) || a.occurrenceCount - b.occurrenceCount).map(item => {
    const row = document.createElement('tr');
    for (const value of [item.word, item.grade, item.errorCount, orderText(item)]) {
      row.insertCell().textContent = value;
    }
    return row;
  });
  byId('weight-body').replaceChildren(...rows);
}

function showWord(item) {
  activeWord = item;
  typedCount = 0;
  wrongKeys = 0;
  wordStartedAt = Date.now();
  currentWord.replaceChildren(...[...activeWord.word].map((letter, index) => {
    const span = document.createElement('span');
    span.className = index < activeWord.target.length ? 'word-letter' : 'word-extra';
    span.textContent = letter;
    return span;
  }));
  byId('current-meaning').textContent = activeWord.meaning;
  handPad.reset();
}

function nextWord() {
  const matching = matchingWords();
  turn += 1;
  const item = pickWord(matching);
  previousWord = item;
  item.occurrenceCount += 1;
  isReview = item.reviewsLeft > 0;
  if (isReview) {
    item.reviewsLeft -= 1;
    item.reviewAt = nextReviewAt();
  }
  showWord(item);
  battle().meet(activeWord);
  wordStatus.textContent = boss?.wordText() ?? `照著${verb()}出上面的英文單字（這個範圍共有 ${matching.length} 個字）`;
  renderWeights();
}

let nextWordTimer;

function typeLetter(key) {
  // 單字已打完、正在等下一題時，多按的鍵不算錯。
  if (typedCount === activeWord.target.length || battle().isOver()) return;
  if (key.toLowerCase() !== activeWord.target[typedCount].toLowerCase()) {
    if (boss?.forgive()) return; // 接點三：剛切換單字時按錯不算
    if (!wrongKeys && !parked) markMistake(activeWord); // 打大魔王時臨時換上的字不排複習
    wrongKeys += 1;
    const attacked = battle().miss(activeWord);
    if (battle().isOver()) wordStatus.textContent = '血量用完了…';
    else if (attacked) wordStatus.textContent = `對手氣炸了，攻擊你！剩下 ${battle().hp()} 格血`;
    else wordStatus.textContent = boss?.missText(activeWord.target[typedCount]) ?? '字母不符，對手更生氣了！請依序輸入上方單字'; // 接點五
    renderWeights();
    return;
  }
  currentWord.children[typedCount].classList.add('correct');
  typedCount += 1;
  const effectName = battle().hit();
  if (typedCount < activeWord.target.length) {
    wordStatus.textContent = `已完成 ${typedCount} / ${activeWord.target.length} 個字母`;
    return;
  }
  streak = wrongKeys ? 0 : streak + 1;
  addRecord({
    studentId,
    grade: activeWord.grade,
    word: activeWord.word,
    seconds: Math.round((Date.now() - wordStartedAt) / 1000),
    errors: wrongKeys,
    streak,
  });
  const healed = !wrongKeys && battle().clean(streak);
  const isNew = album.collect(activeWord.word, streak);
  wordStatus.textContent = boss?.doneText()
    ?? `${effectName}擊倒對手！${isNew ? '收進圖鑑。' : ''}${healed ? `連續 ${streak} 個字沒打錯，補 1 格血！` : ''}準備下一個單字…`;
  if (parked) return boss.tempDone();
  nextWordTimer = setTimeout(nextWord, NEXT_WORD_DELAY);
}

function showRecordStatus({ saved, waiting, rejected, roomWaiting, failed }) {
  const status = byId('record-status');
  const left = [waiting && `${waiting} 個字`, roomWaiting && '房間'].filter(Boolean).join('和');
  const problem = rejected ? `有 ${rejected} 個字沒有存進去，請告訴老師。` : '';
  status.classList.toggle('failed', failed || rejected > 0);
  status.classList.toggle('saved', !left && !rejected);
  if (failed) status.textContent = `⚠ ${problem}${left}還沒存好，暫時送不出去。會自動再試，請先不要關掉網頁。`;
  else if (left) status.textContent = `${problem}已存好 ${saved} 個字，${left}等著存，請等一下再關網頁。`;
  else if (rejected) status.textContent = `⚠ ${problem}其他 ${saved} 個字已存好。`;
  else status.textContent = `✓ 已存好 ${saved} 個字，現在可以關掉網頁。`;
}

// 班級座號第一碼是年級；單字表沒有那個年級就出全部的字。
function gradeOf(code) {
  const grade = `${'零一二三四五六七八九'[code[0]]}年級`;
  return Object.hasOwn(WORD_LISTS, grade) ? grade : 'all';
}

// 登入框下面的說明；需要學生注意時用黃底。
function showLoginHelp(text, important) {
  studentIdHelp.textContent = text;
  studentIdHelp.classList.toggle('notice', important);
}

// 登入碼格式不對時，回傳要告訴學生的話。用閏年檢查，2 月 29 日才會過。
function loginProblem(code) {
  if (!/^\d{5}_\d{4}$/.test(code)) return '請打滿九個數字：五碼班級座號，加上生日的月和日各兩碼';
  const month = Number(code.slice(6, 8)), day = Number(code.slice(8));
  const date = new Date(2024, month - 1, day);
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return '生日好像打錯了：月和日各兩碼，8 月 17 日是 0817';
  return '';
}

byId('start-game').addEventListener('click', async () => {
  const problem = loginProblem(studentIdInput.value);
  if (problem) {
    showLoginHelp(problem, true);
    studentIdInput.focus();
    return;
  }
  studentId = studentIdInput.value;
  studentIdInput.value = `${studentId.slice(0, 6)}••••`; // 上課時旁邊的人看不到生日
  gameStarted = true;
  for (const id of ['vocabulary-panel', 'keyboard-panel', 'game-footer']) byId(id).classList.remove('hidden');
  byId('start-game').classList.add('hidden');
  studentIdInput.readOnly = true;
  studentIdInput.blur(); // 平板內建的鍵盤要收起來，才不會蓋住遊戲
  document.body.classList.add('logged-in');
  gradeSelect.value = gradeOf(studentId);
  showLoginHelp('登入好了，看下面的英文單字照著打', false);
  if (!boss?.login(studentId.slice(0, 5))) nextWord(); // 接點一
  const saved = await album.load(studentId);
  roomPanel.load(saved);
  boss?.progressLoaded(album.progress); // 接點六
  if (RECORD_URL && saved && !saved.words.length) {
    showLoginHelp('第一次玩嗎？直接開始就可以。以前玩過的話，座號或生日可能打錯了，請重新整理網頁再輸入一次', true);
  }
});

studentIdInput.addEventListener('input', () => {
  // 底線自動補上，學生只要打數字。
  const digits = studentIdInput.value.replace(/\D/g, '').slice(0, 9);
  studentIdInput.value = digits.length > 5 ? `${digits.slice(0, 5)}_${digits.slice(5)}` : digits;
});

gradeSelect.append(...Object.keys(WORD_LISTS).map(grade => new Option(grade, grade)));
gradeSelect.addEventListener('change', () => {
  clearTimeout(nextWordTimer);
  gradeSelect.blur(); // 選完年級把焦點還給遊戲，才能直接打字
  if (!boss?.gradeChanged(gradeSelect.value)) nextWord(); // 接點一：等待開始時不出題
});

weightToggle.addEventListener('click', () => {
  const isHidden = weightPanel.classList.toggle('hidden');
  weightToggle.setAttribute('aria-expanded', String(!isHidden));
  renderWeights();
});

// ---------- 音樂鍵盤 ----------
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const keyButtons = [...document.querySelectorAll('.music-key')];
const buttons = new Map(keyButtons.map(button => [button.dataset.code, button]));
const held = new Set();
const readout = byId('current-note');
let audioContext;
let muted = false;

// 依畫面上的按鍵順序，從中央 C 起每鍵高半音，每 36 鍵（三個八度）循環一次。
function noteFor(code) {
  const semitone = keyButtons.indexOf(buttons.get(code)) % 36;
  return {
    label: NOTE_NAMES[semitone % 12] + (4 + Math.floor(semitone / 12)),
    frequency: 261.63 * 2 ** (semitone / 12),
  };
}

function wakeAudio() {
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state !== 'running') audioContext.resume();
}

function playNote(frequency) {
  if (muted) return;
  try {
    wakeAudio();
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.47);
  } catch {
    readout.textContent = '無法播放聲音；按鍵燈光仍可使用';
  }
}

function press(code) {
  if (held.has(code)) return;
  const button = buttons.get(code);
  const note = noteFor(code);
  held.add(code);
  button.classList.add('active');
  readout.textContent = `${button.innerText.trim()} · ${note.label}`;
  playNote(note.frequency);
}

function release(code) {
  held.delete(code);
  buttons.get(code)?.classList.remove('active');
}

window.addEventListener('keydown', event => {
  if (!gameStarted || event.target === gradeSelect || document.querySelector('dialog[open]')) return;
  if (boss?.key(event)) return; // 接點六
  if (event.key.length === 1 && !event.repeat) {
    typeLetter(event.key); // 按著不放不算一直打
    handPad.sync();
  }
  if (!buttons.has(event.code)) return;
  event.preventDefault();
  if (!event.repeat) press(event.code);
});
window.addEventListener('keyup', event => {
  if (!held.has(event.code)) return;
  event.preventDefault();
  release(event.code);
});
window.addEventListener('blur', () => [...held].forEach(release));

keyButtons.forEach(button => {
  const { code } = button.dataset;
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    press(code);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => release(code));
  }
  // 輔助工具觸發的點擊沒有 pointer 事件，另外補上。
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    press(code);
    setTimeout(() => release(code), 180);
  });
});

// ---------- 觸控鍵盤 ----------
// 平板沒有實體鍵盤。這裡的按鍵會送出和實體鍵盤一樣的按鍵事件，所以打字、聲音和大魔王的規則都共用。
const touchKeys = byId('touch-keys');
const touchToggle = byId('touch-toggle');
const TOUCH_ROWS = [
  [...'qwertyuiop'], [...'asdfghjkl'], [...'zxcvbnm'],
  ["'", '-', '/', ' ', 'Enter'], // 單字裡會用到的符號；Enter 只有打大魔王救人時用，平常不顯示
];
const TOUCH_CODES = { "'": 'Quote', '-': 'Minus', '/': 'Slash', ' ': 'Space', Enter: 'Enter' };
const TOUCH_LABELS = { ' ': '空白鍵', Enter: 'Enter 救人' };

touchKeys.append(...TOUCH_ROWS.map(keys => {
  const row = document.createElement('div');
  row.className = 'touch-row';
  row.append(...keys.map(key => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'touch-key';
    button.dataset.key = key;
    button.textContent = TOUCH_LABELS[key] ?? key;
    return button;
  }));
  return row;
}));

function sendKey(button, type) {
  const { key } = button.dataset;
  const code = TOUCH_CODES[key] ?? `Key${key.toUpperCase()}`;
  button.classList.toggle('active', type === 'keydown');
  document.body.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
}

for (const button of touchKeys.querySelectorAll('.touch-key')) {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    sendKey(button, 'keydown');
  });
  button.addEventListener('mousedown', event => event.preventDefault()); // 不搶焦點
  // 手指放開時會連續來好幾個事件，只處理第一個。
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => { if (button.classList.contains('active')) sendKey(button, 'keyup'); });
  }
  // 輔助工具觸發的點擊沒有 pointer 事件，另外補上。
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    sendKey(button, 'keydown');
    setTimeout(() => sendKey(button, 'keyup'), 180);
  });
}

// 手寫寫字格借用觸控鍵盤的按鍵：同一套按下和放開。
function tapKey(key) {
  const button = touchKeys.querySelector(`[data-key="${key}"]`);
  sendKey(button, 'keydown');
  sendKey(button, 'keyup');
}

// on：觸控鍵盤或寫字格（看現在選哪一種）要不要打開。
let touchOpen = false;
function showTouchKeys(on) {
  touchOpen = on;
  const hand = handPad.active();
  touchKeys.hidden = !on || hand;
  document.body.classList.toggle('touch-on', on);
  document.body.classList.toggle('hand-on', on && hand);
  handPad.show(on && hand);
  touchToggle.textContent = `${on ? '收起' : '顯示'}${hand ? '寫字格' : '觸控鍵盤'}`;
  touchToggle.setAttribute('aria-expanded', String(on));
  // 打到一半的字照舊，只換說法。
  for (const element of [wordStatus, studentIdHelp]) {
    element.textContent = element.textContent.replace(/照著[打寫]/, `照著${verb()}`);
  }
}

touchToggle.addEventListener('click', () => showTouchKeys(!touchOpen));
if (navigator.maxTouchPoints > 0) {
  touchToggle.hidden = false;
  handPad.enable();
  showTouchKeys(matchMedia('(hover: none) and (pointer: coarse)').matches); // 有滑鼠的觸控筆電預設不顯示
  // iPad 要等手指離開畫面才准播聲音，只在按下時開聲音會沒有反應。
  for (const type of ['touchend', 'click']) {
    document.addEventListener(type, () => { try { wakeAudio(); } catch { /* 沒有聲音也能玩 */ } }, { passive: true });
  }
}

byId('sound-toggle').addEventListener('click', event => {
  muted = !muted;
  event.currentTarget.setAttribute('aria-pressed', String(muted));
  byId('sound-on').classList.toggle('hidden', muted);
  byId('sound-off').classList.toggle('hidden', !muted);
});
