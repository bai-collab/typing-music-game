// 打大魔王的規則。純模組：不用 Node 專屬功能，不自己讀時鐘或亂數，
// 時間（now，毫秒）和亂數（random）都由呼叫的人傳進來，所以測試可以快轉。

// ---------- 可以調整的數字 ----------
export const RULES = {
  // 魔王血量 ＝ 每個人的份量加總（單位是打對的字母數），依年級不同。年級選「全部」時用三年級的份量。
  HP_PER_PLAYER: { 三年級: 120, 四年級: 160, 五年級: 210, 六年級: 270, all: 120 },
  // 被瞄準後，從畫面出現防禦單字起有幾秒可以打完。
  DEFEND_SECONDS: { 三年級: 8, 四年級: 8, 五年級: 6, 六年級: 6, all: 8 },
  GRACE_SECONDS: 2,       // 服務多等幾秒，吸收送出去和送回來的網路延遲
  MATCH_SECONDS: 300,     // 一場最多幾秒
  PLAYER_HP: 5,           // 每人幾格血
  // 第一階段的暫時做法：還沒有倒下和復活，所以血扣到剩 1 格就不再扣，輸只發生在時間到。第二階段做復活時要改成 0。
  MIN_HP: 1,
  AIM_EVERY_SECONDS: 20,  // 每幾秒瞄準一次
  REST_SECONDS: 45,       // 被瞄準過的人休息幾秒（從被瞄準那一刻起算）；場上只有 1 人時不休息
  MIN_LETTERS: 10,        // 最近打的字母不到這麼多，先不瞄準
  RECENT_LETTERS: 30,     // 用最近幾個字母算打錯比例
  RESCUERS: 3,            // 幾個同學打完救援單字就擋下；在場不到 4 人時改成其他在場的人數
  STUN_SECONDS: 3,        // 擋下後魔王暈幾秒
  STUN_BONUS: 2,          // 暈眩時傷害乘幾倍
  SHORT_WORD_MIN: 2,      // 最少幾個字母；只有一個字母的「I」太快，也看不清楚
  SHORT_WORD: 4,          // 防禦和救援單字最多幾個字母
  TAKEOVER_SECONDS: 10,   // 斷線超過幾秒，別台電腦才能用同一個座號接手
  MAX_PLAYERS: 40,        // 一場最多幾個人（含假同學）
  SWITCH_BUFFER_MS: 350,  // 單字切換後這段時間按錯不算（學生畫面用）
  RECONNECT_SECONDS: 5,   // 幾秒收不到消息就顯示「正在重新連線」（學生畫面用）
  GIVE_UP_SECONDS: 15,    // 幾秒收不到消息就回單人練習（學生畫面用）
  REPORT_MS: 500,         // 學生每隔多久送一次進度（學生畫面用）
  BOTS_DEFAULT: 9,        // 試玩時預設幾個假同學
  BOTS_MAX: 29,
  SPEEDS: { slow: 0.5, normal: 1, fast: 2 }, // 假同學每秒打幾個字母
};

export const GRADES = ['三年級', '四年級', '五年級', '六年級', 'all'];
const BIG_NUMBER = 1_000_000;
const seatNumber = seat => Number(seat.slice(3));

// ---------- 建立 ----------
// words：[{ grade, word, target }]，整份單字表。rules：要蓋掉的數字（測試用）。
export function createGame(words, rules = {}) {
  const shortWords = Object.fromEntries(GRADES.map(grade => [grade, words.filter(item =>
    (grade === 'all' || item.grade === grade) && /^[a-z]+$/i.test(item.target) && item.target.length >= RULES.SHORT_WORD_MIN && item.target.length <= RULES.SHORT_WORD)]));
  return {
    rules: { ...RULES, ...rules },
    shortWords,
    phase: 'lobby',      // lobby 等開始、playing 對戰中、over 結束
    round: 1,            // 第幾場；開始和再打一場都要帶這個編號，連按兩次只算一次
    players: new Map(),  // 座號（五碼）→ 玩家
    aim: null,           // 正在進行的瞄準
    aimCount: 0,         // 瞄準的流水號
    last: null,          // 上一次瞄準的結果
    forced: null,        // 試玩按鈕指定下一次要瞄準的座號
    speed: RULES.SPEEDS.normal,
    bossHp: 0, bossMax: 0, stunUntil: 0, startedAt: 0, endAt: 0, endedAt: 0, nextAimAt: 0, outcome: null,
    stamp: 0,            // 發生需要馬上通知大家的事就加 1
  };
}

const newPlayer = (seat, grade, rules, now) => ({
  seat, grade, bot: false, token: '', conn: '', online: false, offlineAt: now,
  hp: rules.PLAYER_HP, seq: 0, correct: 0, wrong: 0, recent: '', done: 0, restUntil: 0, activeFrom: now,
});

export const playerByConn = (game, conn) => (conn && [...game.players.values()].find(player => player.conn === conn)) || null;
const onlinePlayers = game => [...game.players.values()].filter(player => player.online);

// ---------- 進場與離開 ----------
// token 是學生分頁自己產生的隨機代號；conn 是服務給的這次連線編號。
export function join(game, { seat, token, grade, conn }, now) {
  if (!/^\d{5}$/.test(seat) || !GRADES.includes(grade)) return { ok: false, reason: 'format' };
  let player = game.players.get(seat);
  if (player && !player.bot && player.token !== token &&
      (player.online || now - player.offlineAt < game.rules.TAKEOVER_SECONDS * 1000)) return { ok: false, reason: 'busy' };
  if (!player) {
    if (game.players.size >= game.rules.MAX_PLAYERS) return { ok: false, reason: 'full' };
    player = newPlayer(seat, grade, game.rules, now);
    game.players.set(seat, player);
  }
  const replaced = player.conn;
  // 同一個座號原本是假同學：真人接手，血量照舊，打字的數字從零算起，不會算到假同學打的。
  if (player.bot) Object.assign(player, { seq: 0, correct: 0, wrong: 0, recent: '', activeFrom: now });
  Object.assign(player, { bot: false, token, conn, online: false, offlineAt: now });
  if (game.phase === 'lobby') player.grade = grade; // 開打後年級鎖住
  game.stamp += 1;
  return { ok: true, replaced };
}

// 連線接上或斷掉。
export function setOnline(game, conn, online, now) {
  const player = playerByConn(game, conn);
  if (!player || player.online === online) return;
  player.online = online;
  if (!online) {
    player.offlineAt = now;
    // 被瞄準的人斷線，這次瞄準取消。
    if (game.aim?.seat === player.seat) resolveAim(game, 'canceled', now);
    // 別人斷線，需要的救援人數可能變少，已經夠了就算救到。
    else if (rescuersNeeded(game) && game.aim.helpers.size >= rescuersNeeded(game)) resolveAim(game, 'rescued', now);
  }
  game.stamp += 1;
}

export function setGrade(game, conn, grade) {
  const player = playerByConn(game, conn);
  if (!player || game.phase !== 'lobby' || !GRADES.includes(grade)) return;
  player.grade = grade;
  game.stamp += 1;
}

export function leave(game, conn, now) {
  const player = playerByConn(game, conn);
  if (!player) return;
  setOnline(game, conn, false, now);
  if (game.phase === 'playing') player.conn = ''; // 對戰中離開：位子留著，不再算在場
  else game.players.delete(player.seat);
  game.stamp += 1;
}

// ---------- 開始與再打一場 ----------
export function start(game, { conn, round, bots, speed }, now) {
  const starter = playerByConn(game, conn);
  if (!starter || game.phase !== 'lobby' || round !== game.round) return false;
  if (!Number.isInteger(bots) || bots < 0 || bots > game.rules.BOTS_MAX || !Object.hasOwn(game.rules.SPEEDS, speed)) return false;
  for (const player of [...game.players.values()]) if (player.bot || (!player.online && player !== starter)) game.players.delete(player.seat);
  // 假同學用同班的其他座號，年級跟按開始的人一樣。
  const className = starter.seat.slice(0, 3);
  for (let number = 1, added = 0; added < bots && number < 100 && game.players.size < game.rules.MAX_PLAYERS; number += 1) {
    const seat = className + String(number).padStart(2, '0');
    if (game.players.has(seat)) continue;
    game.players.set(seat, { ...newPlayer(seat, starter.grade, game.rules, now), bot: true, conn: `bot-${seat}`, online: true });
    added += 1;
  }
  let bossMax = 0;
  for (const player of game.players.values()) {
    Object.assign(player, { hp: game.rules.PLAYER_HP, seq: 0, correct: 0, wrong: 0, recent: '', done: 0, restUntil: 0, activeFrom: now });
    bossMax += game.rules.HP_PER_PLAYER[player.grade];
  }
  Object.assign(game, {
    phase: 'playing', speed: game.rules.SPEEDS[speed], bossHp: bossMax, bossMax, stunUntil: 0, aim: null, last: null, forced: null,
    outcome: null, startedAt: now, endAt: now + game.rules.MATCH_SECONDS * 1000, endedAt: 0, nextAimAt: now + game.rules.AIM_EVERY_SECONDS * 1000,
  });
  game.stamp += 1;
  return true;
}

export function again(game, { conn, round }, now) {
  if (!playerByConn(game, conn) || game.phase !== 'over' || round !== game.round) return false;
  for (const player of [...game.players.values()]) {
    if (player.bot || (!player.online && now - player.offlineAt >= game.rules.TAKEOVER_SECONDS * 1000)) game.players.delete(player.seat);
    else Object.assign(player, { hp: game.rules.PLAYER_HP, seq: 0, correct: 0, wrong: 0, recent: '', done: 0, restUntil: 0 });
  }
  Object.assign(game, { phase: 'lobby', round: game.round + 1, aim: null, last: null, forced: null, outcome: null, bossHp: 0, bossMax: 0, stunUntil: 0 });
  game.stamp += 1;
  return true;
}

// 試玩專用：讓魔王下一次瞄準自己。
export function aimMe(game, { conn, round }) {
  const player = playerByConn(game, conn);
  if (!player || game.phase !== 'playing' || round !== game.round) return;
  game.forced = player.seat;
  game.stamp += 1;
}

// ---------- 進度 ----------
// 送來的是「這一場到目前為止」打對幾個、打錯幾個和流水號，不是「再加一個」，所以重送、亂序、晚到都不會多算。
// done 是最後打完的瞄準編號（沒有就是 0），took 是那個單字在學生畫面上花了幾毫秒。
export function report(game, data, now, random) {
  tick(game, now, random);
  const player = playerByConn(game, data.conn);
  if (!player) return { ok: false, reason: 'unknown' };
  const count = value => Number.isInteger(value) && value >= 0 && value <= BIG_NUMBER;
  if (![data.round, data.seq, data.correct, data.wrong, data.done, data.took].every(count) ||
      typeof data.recent !== 'string' || !/^[01]*$/.test(data.recent) || data.recent.length > game.rules.RECENT_LETTERS) {
    return { ok: false, reason: 'format' };
  }
  if (game.phase !== 'playing' || data.round !== game.round || data.seq <= player.seq) return { ok: true };
  const gained = Math.max(0, data.correct - player.correct);
  Object.assign(player, { seq: data.seq, correct: player.correct + gained, wrong: Math.max(player.wrong, data.wrong), recent: data.recent });
  if (gained) {
    game.bossHp = Math.max(0, game.bossHp - gained * (now < game.stunUntil ? game.rules.STUN_BONUS : 1));
    if (!game.bossHp) return finish(game, 'win', now), { ok: true };
  }
  const { aim } = game;
  if (aim && data.done === aim.id && data.took <= aim.durationMs && !aim.helpers.has(player.seat)) {
    player.done = aim.id;
    if (player.seat === aim.seat) resolveAim(game, 'self', now);
    else {
      aim.helpers.add(player.seat);
      game.stamp += 1;
      const need = rescuersNeeded(game);
      if (need && aim.helpers.size >= need) resolveAim(game, 'rescued', now);
    }
  }
  return { ok: true };
}

function finish(game, outcome, now) {
  Object.assign(game, { phase: 'over', outcome, aim: null, forced: null, stunUntil: 0, endedAt: now });
  game.stamp += 1;
}

// ---------- 瞄準 ----------
export function rescuersNeeded(game) {
  if (!game.aim) return 0;
  const others = onlinePlayers(game).filter(player => player.seat !== game.aim.seat).length;
  return Math.min(game.rules.RESCUERS, others);
}

// 某個玩家在這次瞄準要打的短字。由這次瞄準的亂數和座號決定，中途才進來的人也拿得到。
export function wordFor(game, player) {
  const list = game.shortWords[player.grade];
  const spot = (game.aim.seed + seatNumber(player.seat) * 0.618034) % 1;
  return list[Math.floor(spot * list.length)];
}

function resolveAim(game, outcome, now) {
  const { aim } = game;
  const target = game.players.get(aim.seat);
  let lost = false;
  if (outcome === 'missed' && target.hp > game.rules.MIN_HP) {
    target.hp -= 1;
    lost = true;
  }
  if (outcome === 'self' || outcome === 'rescued') game.stunUntil = now + game.rules.STUN_SECONDS * 1000;
  game.last = { id: aim.id, seat: aim.seat, outcome, lost, helpers: [...aim.helpers] };
  game.aim = null;
  game.stamp += 1;
}

// 打錯比例最高的人；一樣高就隨機。
function pickTarget(game, now, random) {
  const present = onlinePlayers(game);
  const forced = present.find(player => player.seat === game.forced);
  if (forced) return forced;
  const rate = player => [...player.recent].filter(mark => mark === '0').length / player.recent.length;
  const ready = present.filter(player => player.recent.length >= game.rules.MIN_LETTERS && (present.length === 1 || now >= player.restUntil));
  if (!ready.length) return null;
  const worst = Math.max(...ready.map(rate));
  const choices = ready.filter(player => rate(player) === worst);
  return choices[Math.floor(random() * choices.length)];
}

export function tick(game, now, random) {
  if (game.phase !== 'playing') return;
  if (game.aim && now > game.aim.deadline) resolveAim(game, 'missed', now);
  if (now >= game.endAt) return finish(game, 'lose', now);
  if (game.aim || now < game.nextAimAt) return;
  const target = pickTarget(game, now, random);
  if (!target) return; // 還沒有人符合，下一拍再看
  if (target.seat === game.forced) game.forced = null;
  const durationMs = game.rules.DEFEND_SECONDS[target.grade] * 1000;
  game.aim = {
    id: ++game.aimCount, seat: target.seat, durationMs, deadline: now + durationMs + game.rules.GRACE_SECONDS * 1000,
    helpers: new Set(), seed: random(),
  };
  game.nextAimAt = now + game.rules.AIM_EVERY_SECONDS * 1000;
  target.restUntil = now + game.rules.REST_SECONDS * 1000;
  game.stamp += 1;
}

// ---------- 給某一台電腦看的內容 ----------
// 只有座號；別人的打錯次數和比例不會傳出去。
export function view(game, conn, now) {
  const me = playerByConn(game, conn);
  if (!me) return null;
  const present = onlinePlayers(game);
  const { aim, rules } = game;
  return {
    phase: game.phase, round: game.round, outcome: game.outcome,
    bossHp: game.bossHp, bossMax: game.bossMax,
    leftMs: game.phase === 'playing' ? Math.max(0, Math.round((game.endAt - now) / 100) * 100) : 0,
    stunned: now < game.stunUntil,
    humans: present.filter(player => !player.bot).map(player => seatNumber(player.seat)).sort((a, b) => a - b),
    present: present.length,
    me: {
      number: seatNumber(me.seat), grade: me.grade, hp: me.hp, maxHp: rules.PLAYER_HP,
      seq: me.seq, correct: me.correct, wrong: me.wrong, recent: me.recent, done: me.done,
      activeMs: Math.max(0, Math.round(((game.phase === 'over' ? game.endedAt : now) - me.activeFrom) / 100) * 100),
      forced: game.forced === me.seat,
    },
    aim: aim && {
      id: aim.id, number: seatNumber(aim.seat), mine: aim.seat === me.seat, durationMs: aim.durationMs,
      leftMs: Math.max(0, Math.round((aim.deadline - rules.GRACE_SECONDS * 1000 - now) / 100) * 100),
      helped: aim.helpers.size, need: rescuersNeeded(game), iHelped: aim.helpers.has(me.seat),
      word: { grade: wordFor(game, me).grade, word: wordFor(game, me).word },
    },
    last: game.last && {
      id: game.last.id, number: seatNumber(game.last.seat), mine: game.last.seat === me.seat,
      outcome: game.last.outcome, lost: game.last.lost, iHelped: game.last.helpers.includes(me.seat),
    },
  };
}
