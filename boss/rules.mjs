// 打大魔王的規則。純模組：不用 Node 專屬功能，不自己讀時鐘或亂數，
// 時間（now，毫秒）和亂數（random）都由呼叫的人傳進來，所以測試可以快轉。

// ---------- 老師每一場可以選的兩個設定 ----------
// 兩組的第一個都是預設。name 和 note 會顯示在老師畫面和試玩設定上。
export const STYLES = {
  even: { name: '三種差不多強', note: '三種徽章幫的忙差不多。',
    rules: { BADGE_ATTACK: 0.02, BADGE_HEARTS_PER: 1, BADGE_HEART_ATTACK: 0.02, SHIELD_STUN_SECONDS: 5 } },
  attack: { name: '偏攻擊', note: '「打完不同字」的徽章最有用，另外兩種幫得少。',
    rules: { BADGE_ATTACK: 0.05, BADGE_HEARTS_PER: 1, BADGE_HEART_ATTACK: 0, SHIELD_STUN_SECONDS: 0 } },
  tank: { name: '偏生存', note: '「連續沒打錯」的徽章一個多 2 顆愛心，比較耐打。',
    rules: { BADGE_ATTACK: 0.02, BADGE_HEARTS_PER: 2, BADGE_HEART_ATTACK: 0, SHIELD_STUN_SECONDS: 0 } },
};
// defend：瞄準的作答秒數；area：範圍技的作答秒數（黑霧另外多給）；
// portion：第 1 級、標準血量時每個人的份量（打對的字母數）。沒有徽章時三個方向打起來完全一樣，所以份量只跟緊張程度有關。
export const TENSIONS = {
  relaxed: { name: '輕鬆', note: '被瞄準和範圍技有比較多時間打完。', defend: 28, area: 32, portion: 95 },
  tense: { name: '緊張', note: '作答時間短一些，比較容易掉愛心。', defend: 22, area: 26, portion: 95 },
};
export const DEFAULT_STYLE = 'even';
export const DEFAULT_TENSION = 'relaxed';

// 某個方向和緊張程度對應到的規則數字。
export function settingRules(style, tension) {
  const all = value => ({ 三年級: value, 四年級: value, 五年級: value, 六年級: value, all: value });
  const { defend, area, portion } = TENSIONS[tension];
  return { ...STYLES[style].rules, DEFEND_SECONDS: all(defend), AREA_SECONDS: all(area), HP_PER_PLAYER: all(portion) };
}

// ---------- 可以調整的數字 ----------
export const RULES = {
  // 預設那一組的 HP_PER_PLAYER（每人份量，可依年級不同；年級選「全部」時用三年級的）、作答秒數和徽章數字。
  ...settingRules(DEFAULT_STYLE, DEFAULT_TENSION),

  // ----- 魔王血量 -----
  LEVEL_HP_STEP: 0.06,                        // 每升一級，每人份量多幾成
  MAX_LEVEL: 10,                              // 最高幾級
  HP_SMALL: [0.63, 0.81, 0.85, 0.89, 0.91, 0.93, 0.94, 0.95, 0.96, 0.97, 0.97, 0.97, 0.98, 0.98], // 人很少時每人份量打折：第 1 個是 1 人、第 2 個是 2 人……15 人起不打折
  // 老師選的「魔王血量」五段（模擬校正，見 balance/結果.md）。倍率不到 1 的兩段打贏不升級。
  HP_SCALES: { lowest: 0.6, low: 0.78, normal: 1, high: 1.22, highest: 1.5 },
  HP_SCALE_NAMES: { lowest: '少很多', low: '少一點', normal: '標準', high: '多一點', highest: '多很多' },
  MATCH_SECONDS: 300,                         // 一場最多幾秒

  // ----- 學生血量 -----
  AIM_DAMAGE: 1,          // 瞄準沒擋下扣幾格
  AREA_DAMAGE: 1,         // 範圍技沒打完扣幾格（全班打完的人夠多時）
  AREA_DAMAGE_FAIL: 2,    // 打完的人不到八成時，沒打完的扣幾格
  PLAYER_HP: 5,           // 每人基本幾格血
  REVIVE_HP: 2,           // 倒下後復活帶幾格血
  REVIVE_WORDS: 3,        // 倒下的人自己打對幾個字就復活
  SOLO_REVIVE_WORDS: 1,   // 沒有人站得起來幫忙時（只有 1 個人在場，或在場的人全倒下）：打完換上來的 1 個短字就復活
  REVIVE_SAFE_SECONDS: 15, // 剛復活的人至少幾秒不被瞄準
  SPLIT_MIN_STANDING: 4,  // 有人被瞄準又有人倒下時，站著的人至少幾個才分兩組去救
  LATE_SAFE_SECONDS: 6,   // 開打後才進場的人先看 5 秒規則：這段時間不瞄準、範圍技不扣他
  SAVERS: 2,              // 幾個同學打完救援單字就救活倒下的人（在場人少時改成其他還站著的人數）
  IDLE_SECONDS: 30,       // 幾秒沒按鍵，就不算進「八成」和「過半倒下」
  DOOM_SECONDS: 30,       // 過半的人同時倒下後，幾秒內沒救回來就是魔王贏（三年級打一個字母中位約 3.5 秒）

  // ----- 瞄準 -----
  // 作答秒數（DEFEND_SECONDS）跟著緊張程度，見上面的表。實測最慢的三年級生打 4 個字母要約 29 秒。
  GRACE_SECONDS: 2,       // 服務多等幾秒，吸收送出去和送回來的網路延遲
  AIM_EVERY_SECONDS: 20,  // 每幾秒瞄準一次
  REST_SECONDS: 45,       // 被瞄準過的人休息幾秒（從被瞄準那一刻起算）；場上只有 1 人時不休息
  MIN_LETTERS: 10,        // 最近打的字母不到這麼多，先不瞄準
  RECENT_LETTERS: 30,     // 用最近幾個字母算打錯比例
  RESCUERS: 3,            // 幾個同學打完救援單字就擋下瞄準；在場不到 4 人時改成其他在場的人數
  STUN_SECONDS: 3,        // 擋下後魔王暈幾秒
  STUN_BONUS: 2,          // 暈眩時傷害乘幾倍
  GAP_SECONDS: 3,         // 上一次瞄準或範圍技結束後，至少隔幾秒才有下一個

  // ----- 範圍技（火焰、冰凍、黑霧輪流放） -----
  AREA_FROM: 0.85,        // 魔王血量剩幾成以下開始放
  AREA_EVERY_SECONDS: 60, // 每幾秒放一次
  AREA_WARN_SECONDS: 5,   // 預告幾秒
  AREA_PASS_TENTHS: 8,    // 打完的人有幾成（8 ＝八成），沒打完的人才只扣 1 格
  HIT_SHOW_MS: 700,       // 打對字母後，團戰畫面上的黑影顯示「正在打」多久
  FOG_EXTRA_SECONDS: 4,   // 黑霧多給幾秒
  FOG_SHOW_SECONDS: 3,    // 黑霧：英文先給看幾秒
  FOG_STUCK_SECONDS: 3,   // 黑霧：卡住幾秒露出下一個字母
  LEVEL_SECONDS_CUT: 0.5, // 每升一級，作答時間少幾秒
  MIN_ANSWER_SECONDS: 5,  // 作答時間最短幾秒

  // ----- 狂暴 -----
  RAGE_FROM: 0.25,           // 魔王血量剩幾成以下狂暴
  RAGE_AIM_EVERY_SECONDS: 17,  // 狂暴時每幾秒瞄準一次
  RAGE_AREA_EVERY_SECONDS: 50, // 狂暴時每幾秒放一次範圍技
  RAGE_BONUS: 1.25,          // 狂暴時全班傷害乘幾倍

  // ----- 徽章戰力 -----
  // 每個徽章多多少（BADGE_ATTACK、BADGE_HEARTS_PER、BADGE_HEART_ATTACK、SHIELD_STUN_SECONDS）跟著徽章方向，見上面的表。
  // SHIELD_STUN_SECONDS：開護盾後魔王暈幾秒，再乘上在場每人平均有幾個護盾徽章。
  BADGE_ATTACK_MAX: 6,    // 「打完不同字數」徽章最多算幾個
  BADGE_HEARTS_MAX: 3,    // 「連續沒打錯」徽章最多算幾個
  BADGE_SHIELD_MAX: 4,    // 「打完整個年級」徽章最多幾個；有 1 個就能開護盾
  SHIELD_KEY: '=',        // 開護盾的按鍵（單字裡不會出現，也不是數字鍵或 Enter）

  // ----- 單字 -----
  SHORT_WORD_MIN: 2,      // 防禦、救援、火焰最少幾個字母；只有一個字母的「I」太快，也看不清楚
  SHORT_WORD: 4,          // 防禦、救援、火焰最多幾個字母
  LONG_WORD: [4, 4],          // 冰凍的字母數
  FOG_WORD: [3, 4],           // 黑霧的字母數（而且要有圖）

  // ----- 其他 -----
  AWARD_MIN_PLAYERS: 3,   // 真人不到幾個就不頒獎
  AWARD_MIN_KEYS: 20,     // 「進步最多」前後半場各要打幾個字母
  AWARD_MIN_STREAK: 10,   // 「最長連擊」至少幾下才頒
  // 結束畫面建議下一場的魔王血量：照這一場實際打掉的血，推算一整場打得掉幾隻「標準」魔王（strength），
  // 選「打得掉的量至少是血量這麼多倍」裡面血最多的那一段（模擬校正，見 balance/結果.md）。
  ADVICE_NEED: 1.04,
  // 人少時每一場起伏大，門檻高一點（建議保守一點）。
  ADVICE_NEED_SMALL: 1.18,
  ADVICE_SMALL_TEAM: 15,  // 全隊不到這麼多人算人少
  MAX_PLAYERS: 40,        // 一場最多幾個人（含假同學）
  TAKEOVER_SECONDS: 10,   // 斷線超過幾秒，別台電腦才能用同一個座號接手
  SWITCH_BUFFER_MS: 350,  // 單字切換後這段時間按錯不算（學生畫面用）
  RECONNECT_SECONDS: 5,   // 幾秒收不到消息就顯示「正在重新連線」（學生畫面用）
  GIVE_UP_SECONDS: 15,    // 幾秒收不到消息就回單人練習（學生畫面用）
  REPORT_MS: 500,         // 學生每隔多久送一次進度（學生畫面用）
  DONE_KEPT: 6,           // 學生每次送進度時，附上最近打完的幾個事件（掉一包也補得回來）
  BOTS_DEFAULT: 9,        // 試玩時預設幾個假同學
  BOTS_MAX: 29,
  SPEEDS: { slow: 0.2, normal: 0.3, fast: 0.6 }, // 中位假同學每秒打對幾個字母（三年級實測中位 0.29）

  // ----- 檢查學生電腦送來的數字（和難度無關） -----
  // 三年級實測最快每秒 0.61 個字母，成人試玩可能到 10 個，所以上限留得很寬，只擋不可能的數字。
  MAX_LETTERS_PER_SECOND: 15, // 打對的字母，每秒最多算幾個
  LETTERS_SPARE: 30,          // 沒用完的額度最多存幾個，網路一時塞住、兩份進度擠在一起到也不會誤擋
  ACCURACY_MIN_PLAYERS: 3,    // 真人不到幾個，就不寫全班正確率（不然等於公布某個人的）
};

export const GRADES = ['三年級', '四年級', '五年級', '六年級', 'all'];
export const AREA_KINDS = ['fire', 'ice', 'fog'];
const UNIT = 1000;            // 血量用整數算：打對一個字母是 1000，加成才不會有小數誤差
const BIG_NUMBER = 1_000_000;
export const seatNumber = seat => Number(seat.slice(3));
// 假同學的代號是 bot01、bot02……，和五碼座號不會衝突；畫面上一律叫「假同學 1」。
export const isBotSeat = seat => seat.startsWith('bot');
export const seatName = seat => (isBotSeat(seat) ? `假同學 ${seatNumber(seat)}` : `${seatNumber(seat)} 號`);

// ---------- 建立 ----------
// words：[{ grade, word, target, pic }]，整份單字表（pic 表示有圖）。rules：要蓋掉的數字（測試用）。
// firstRound：第一場的場次編號。服務每次啟動都給不同的數字，舊畫面的累計數就不會算進新的場次。
export function createGame(words, rules = {}, { firstRound = 1 } = {}) {
  const merged = { ...RULES, ...rules };
  // 之後換設定時，這裡給的數字（測試用）一樣蓋在最上面。
  const overrides = { ...rules };
  const pick = ([min, max], extra = () => true) => Object.fromEntries(GRADES.map(grade => [grade, words.filter(item =>
    (grade === 'all' || item.grade === grade) && /^[a-z]+$/i.test(item.target) && item.target.length >= min && item.target.length <= max && extra(item))]));
  const short = pick([merged.SHORT_WORD_MIN, merged.SHORT_WORD]);
  const long = pick(merged.LONG_WORD);
  const fog = pick(merged.FOG_WORD, item => item.pic);
  return {
    rules: merged,
    overrides,
    style: DEFAULT_STYLE,     // 這一場的徽章方向和緊張程度；開打後不會變
    tension: DEFAULT_TENSION,
    words: {
      short,
      fire: short,
      ice: Object.fromEntries(GRADES.map(grade => [grade, long[grade].length ? long[grade] : short[grade]])),
      fog: Object.fromEntries(GRADES.map(grade => [grade, fog[grade].length ? fog[grade] : short[grade]])),
    },
    phase: 'lobby',      // lobby 等開始、playing 對戰中、over 結束
    round: firstRound,   // 第幾場；開始、結束和再打一場都要帶這個編號，連按兩次只算一次
    players: new Map(),  // 座號（五碼）→ 玩家
    eventId: 0,          // 瞄準、範圍技、倒下共用的流水號
    aim: null,           // 正在進行的瞄準
    aimCount: 0,
    area: null,          // 正在進行的範圍技
    areaCount: 0,
    last: null,          // 上一次瞄準的結果
    lastArea: null,      // 上一次範圍技的結果
    lastRevive: null,    // 上一個復活的人
    forced: null,        // 試玩按鈕指定下一次要瞄準的座號
    shield: { used: false, by: 0, name: '' },
    speed: merged.SPEEDS.normal, // 假同學的打字速度
    level: 1, scale: 'normal', classCode: '',
    bossHp: 0, bossMax: 0, stunUntil: 0, startedAt: 0, endAt: 0, endedAt: 0,
    nextAimAt: 0, nextAreaAt: 0, quietUntil: 0, doomAt: 0, outcome: null, reason: '', result: null,
    stamp: 0,            // 發生需要馬上通知大家的事就加 1
    // 這一場的傷害明細，調平衡用；只留在服務端，view 和 teacherView 不會帶出去。開打時清空。
    // 每一筆：{ at 毫秒, seat, letters 打對幾個字母（基本傷害）, attack／stun／rage 三個倍率（沒有就是 1）, damage 魔王實際扣的字母血量 }
    hits: [],
  };
}

// claimed 是學生電腦說的累計數，correct 是真的算進去的；兩個不一樣，代表有一段不合理的暴增沒算。
const newStats = now => ({
  seq: 0, claimed: 0, reportAt: now, spare: null, correct: 0, wrong: 0, recent: '', words: 0, missed: 0, streak: 0, restUntil: 0, rescues: 0, down: null, marks: [],
  activeFrom: now, activeAt: now, readySince: now, safeUntil: 0, introUntil: 0, hitAt: -Infinity,
});
const newPlayer = (seat, grade, rules, now) => ({
  seat, grade, bot: false, token: '', conn: '', online: false, offlineAt: now,
  badges: { attack: 0, hearts: 0, shield: 0 }, hp: rules.PLAYER_HP, ...newStats(now),
});

export const maxHp = (game, player) => game.rules.PLAYER_HP + player.badges.hearts * game.rules.BADGE_HEARTS_PER;
const attackBonus = (game, player) => player.badges.attack * game.rules.BADGE_ATTACK + player.badges.hearts * game.rules.BADGE_HEART_ATTACK;

export const playerByConn = (game, conn) => (conn && [...game.players.values()].find(player => player.conn === conn)) || null;
const onlinePlayers = game => [...game.players.values()].filter(player => player.online);
const standing = game => onlinePlayers(game).filter(player => player.hp > 0);
const idle = (game, player, now) => now - player.activeAt > game.rules.IDLE_SECONDS * 1000;
export const enraged = game => game.phase === 'playing' && game.bossHp <= game.bossMax * game.rules.RAGE_FROM;

// 目前進場的真人最多的那一班（座號前三碼）。
export function classCodeOf(game) {
  const count = new Map();
  for (const player of onlinePlayers(game)) if (!player.bot) count.set(player.seat.slice(0, 3), (count.get(player.seat.slice(0, 3)) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '';
}

// 進場的真人全部同一班時回那一班；沒有人、或混了兩班以上回空字串。
export function soleClass(game) {
  const codes = new Set(onlinePlayers(game).filter(player => !player.bot).map(player => player.seat.slice(0, 3)));
  return codes.size === 1 ? [...codes][0] : '';
}

// ---------- 進場與離開 ----------
// token 是學生分頁自己產生的隨機代號；conn 是服務給的這次連線編號。
export function join(game, { seat, token, grade, conn }, now) {
  if (!/^\d{5}$/.test(seat) || !GRADES.includes(grade)) return { ok: false, reason: 'format' };
  let player = game.players.get(seat);
  if (player && player.token !== token &&
      (player.online || now - player.offlineAt < game.rules.TAKEOVER_SECONDS * 1000)) return { ok: false, reason: 'busy' };
  const newcomer = !player;
  if (!player) {
    // 不在對戰中時，上一班已經離開的人不佔位子。
    if (game.players.size >= game.rules.MAX_PLAYERS && game.phase !== 'playing') {
      for (const other of [...game.players.values()]) {
        if (!other.bot && !other.online && now - other.offlineAt >= game.rules.TAKEOVER_SECONDS * 1000) game.players.delete(other.seat);
      }
    }
    if (game.players.size >= game.rules.MAX_PLAYERS) return { ok: false, reason: 'full' };
    player = newPlayer(seat, grade, game.rules, now);
    game.players.set(seat, player);
  }
  const replaced = player.conn;
  Object.assign(player, { token, conn, online: false, offlineAt: now });
  // 開打後第一次進來的人先看簡短規則，這段時間不瞄準他。重新整理不算，不能靠重新整理躲攻擊。
  if (newcomer && game.phase === 'playing') player.introUntil = player.safeUntil = now + game.rules.LATE_SAFE_SECONDS * 1000;
  if (game.phase === 'lobby') player.grade = grade; // 開打後年級鎖住
  game.stamp += 1;
  return { ok: true, replaced };
}

// 換班：等待時新的班進來，上一班斷線的座號就收掉。同一班斷線的留著，讓老師看得到。
function dropLastClass(game, comer, now) {
  const code = comer.seat.slice(0, 3);
  // 還有別班的人在線上時不收，免得一個打錯班級的人把真的那一班斷線的清掉。
  if (soleClass(game) !== code) return;
  for (const other of [...game.players.values()]) {
    if (!other.bot && !other.online && other.seat.slice(0, 3) !== code && now - other.offlineAt >= game.rules.TAKEOVER_SECONDS * 1000) game.players.delete(other.seat);
  }
}

// 連線接上或斷掉。
export function setOnline(game, conn, online, now) {
  const player = playerByConn(game, conn);
  if (!player || player.online === online) return;
  player.online = online;
  if (online) {
    if (game.phase === 'lobby') dropLastClass(game, player, now);
    // 只有還在看規則的人往後延。剛復活的保護只管瞄準，重新整理不能連範圍技也躲掉。
    player.readySince = Math.max(now, player.introUntil);
    player.activeAt = now;
    splitRescue(game);
  } else {
    player.offlineAt = now;
    // 被瞄準的人斷線，這次瞄準取消。
    if (game.aim?.seat === player.seat) resolveAim(game, 'canceled', now);
    // 別人斷線，需要的救援人數可能變少，已經夠了就算救到。
    else if (game.aim && rescuersNeeded(game) && game.aim.helpers.size >= rescuersNeeded(game)) resolveAim(game, 'rescued', now);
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

// ---------- 徽章戰力 ----------
// 學生瀏覽器回報自己有幾個徽章；只增不減、超過上限不算，所以晚讀到、重複回報都不會多加。
export function setBadges(game, { conn, attack, hearts, shield }) {
  const player = playerByConn(game, conn);
  const count = value => Number.isInteger(value) && value >= 0 && value <= BIG_NUMBER;
  if (!player || ![attack, hearts, shield].every(count)) return false;
  const { rules } = game;
  const next = {
    attack: Math.max(player.badges.attack, Math.min(attack, rules.BADGE_ATTACK_MAX)),
    hearts: Math.max(player.badges.hearts, Math.min(hearts, rules.BADGE_HEARTS_MAX)),
    shield: Math.max(player.badges.shield, Math.min(shield, rules.BADGE_SHIELD_MAX)),
  };
  if (Object.keys(next).every(key => next[key] === player.badges[key])) return true;
  const extra = (next.hearts - player.badges.hearts) * rules.BADGE_HEARTS_PER;
  player.badges = next;
  // 只補多出來的上限；倒下的人不能靠這個復活。
  if (player.hp > 0) player.hp += extra;
  game.stamp += 1;
  return true;
}

function classBonus(game) {
  const list = [...game.players.values()].filter(player => player.online && !player.bot);
  return {
    attack: list.length ? Math.round(list.reduce((sum, player) => sum + attackBonus(game, player), 0) / list.length * 100) : 0,
    hearts: list.reduce((sum, player) => sum + player.badges.hearts * game.rules.BADGE_HEARTS_PER, 0),
    shields: list.filter(player => player.badges.shield > 0).length,
  };
}

// ---------- 開始、結束與再打一場（只有老師能按） ----------
const validSetting = (style, tension) => Object.hasOwn(STYLES, style) && Object.hasOwn(TENSIONS, tension);

// 換成老師選的方向和緊張程度。只有等待畫面能換；開打時 start 也會叫它。
export function preset(game, { style, tension }) {
  if (game.phase !== 'lobby' || !validSetting(style, tension)) return false;
  if (style === game.style && tension === game.tension) return true;
  Object.assign(game, { style, tension, rules: { ...RULES, ...settingRules(style, tension), ...game.overrides } });
  for (const player of game.players.values()) player.hp = maxHp(game, player);
  game.stamp += 1;
  return true;
}

export function start(game, { round, bots, speed, level = 1, scale = 'normal', style = DEFAULT_STYLE, tension = DEFAULT_TENSION }, now) {
  if (game.phase !== 'lobby' || round !== game.round || !validSetting(style, tension)) return false;
  let { rules } = game;
  if (!Number.isInteger(bots) || bots < 0 || bots > rules.BOTS_MAX || !Object.hasOwn(rules.SPEEDS, speed)) return false;
  if (!Number.isInteger(level) || level < 1 || level > rules.MAX_LEVEL || !Object.hasOwn(rules.HP_SCALES, scale)) return false;
  const humans = onlinePlayers(game).filter(player => !player.bot);
  if (!humans.length) return false;
  preset(game, { style, tension }); // 前面都沒問題才換
  ({ rules } = game);
  const classCode = classCodeOf(game);
  for (const player of [...game.players.values()]) if (player.bot || !player.online) game.players.delete(player.seat);
  // 假同學的年級跟班上最多人選的一樣。
  const grades = new Map();
  for (const { grade } of humans) grades.set(grade, (grades.get(grade) ?? 0) + 1);
  const botGrade = [...grades].sort((a, b) => b[1] - a[1])[0][0];
  for (let number = 1; number <= bots && game.players.size < rules.MAX_PLAYERS; number += 1) {
    const seat = `bot${String(number).padStart(2, '0')}`;
    game.players.set(seat, { ...newPlayer(seat, botGrade, rules, now), bot: true, conn: `bot-${number}`, online: true });
  }
  let portion = 0;
  for (const player of game.players.values()) {
    Object.assign(player, { ...newStats(now), hp: maxHp(game, player) });
    portion += rules.HP_PER_PLAYER[player.grade];
  }
  const small = rules.HP_SMALL[game.players.size - 1] ?? 1;
  const bossMax = Math.round(portion * small * (1 + rules.LEVEL_HP_STEP * (level - 1)) * rules.HP_SCALES[scale]) * UNIT;
  Object.assign(game, {
    phase: 'playing', speed: rules.SPEEDS[speed], level, scale, classCode, bossHp: bossMax, bossMax, stunUntil: 0,
    aim: null, area: null, areaCount: 0, last: null, lastArea: null, lastRevive: null, forced: null,
    shield: { used: false, by: 0, name: '' }, outcome: null, reason: '', result: null, doomAt: 0, quietUntil: 0,
    startedAt: now, endAt: now + rules.MATCH_SECONDS * 1000, endedAt: 0, hits: [],
    nextAimAt: now + rules.AIM_EVERY_SECONDS * 1000, nextAreaAt: now,
  });
  game.stamp += 1;
  return true;
}

// 老師提早結束這一場：不算輸贏。
export function end(game, { round }, now) {
  if (game.phase !== 'playing' || round !== game.round) return false;
  finish(game, 'stopped', now, '');
  return true;
}

export function again(game, { round }, now) {
  if (game.phase !== 'over' || round !== game.round) return false;
  for (const player of [...game.players.values()]) {
    if (player.bot || (!player.online && now - player.offlineAt >= game.rules.TAKEOVER_SECONDS * 1000)) game.players.delete(player.seat);
    else Object.assign(player, { ...newStats(now), hp: maxHp(game, player) });
  }
  Object.assign(game, {
    phase: 'lobby', round: game.round + 1, aim: null, area: null, last: null, lastArea: null, lastRevive: null, forced: null,
    shield: { used: false, by: 0, name: '' }, outcome: null, reason: '', result: null, doomAt: 0, bossHp: 0, bossMax: 0, stunUntil: 0,
  });
  game.stamp += 1;
  return true;
}

// 試玩專用：讓魔王下一次瞄準指定的人。
export function aimMe(game, { conn, round }) {
  const player = playerByConn(game, conn);
  if (!player || game.phase !== 'playing' || round !== game.round) return;
  game.forced = player.seat;
  game.stamp += 1;
}

// ---------- 進度 ----------
// 這段時間打得出這麼多字母嗎？額度照上一份進度到現在過了幾秒算；斷線最久算到「回單人練習」的秒數。
function believable(game, player, letters, now) {
  const { MAX_LETTERS_PER_SECOND, LETTERS_SPARE, GIVE_UP_SECONDS } = game.rules;
  const seconds = Math.min(GIVE_UP_SECONDS, Math.max(0, now - player.reportAt) / 1000);
  const budget = (player.spare ?? LETTERS_SPARE) + seconds * MAX_LETTERS_PER_SECOND;
  const ok = letters <= budget;
  player.reportAt = now;
  player.spare = Math.min(LETTERS_SPARE, ok ? budget - letters : budget);
  return ok;
}

// 送來的是「這一場到目前為止」打對幾個、打錯幾個、打完幾個字和流水號，不是「再加一個」，
// 所以重送、亂序、晚到都不會多算。done 是最近打完的事件 [{ id, took }]，took 是那個單字在學生畫面上花了幾毫秒。
export function report(game, data, now, random) {
  tick(game, now, random);
  const player = playerByConn(game, data.conn);
  if (!player) return { ok: false, reason: 'unknown' };
  const { rules } = game;
  const count = value => Number.isInteger(value) && value >= 0 && value <= BIG_NUMBER;
  if (!(Number.isSafeInteger(data.round) && data.round >= 0) ||
      ![data.seq, data.correct, data.wrong, data.words, data.missed, data.streak].every(count) ||
      typeof data.recent !== 'string' || !/^[01]*$/.test(data.recent) || data.recent.length > rules.RECENT_LETTERS ||
      !Array.isArray(data.done) || data.done.length > rules.DONE_KEPT ||
      !data.done.every(item => item && typeof item === 'object' && count(item.id) && count(item.took))) {
    return { ok: false, reason: 'format' };
  }
  if (game.phase !== 'playing' || data.round !== game.round || data.seq <= player.seq) return { ok: true };
  const claimed = Math.max(0, data.correct - player.claimed);
  player.claimed += claimed;
  // 不合理的暴增整段不算，也不會之後慢慢補算；下一份進度從新的累計數接著算。
  if (!believable(game, player, claimed, now)) {
    player.seq = data.seq;
    return { ok: true };
  }
  const gained = claimed;
  const wrong = Math.max(player.wrong, data.wrong);
  if (gained || wrong > player.wrong) player.activeAt = now;
  Object.assign(player, {
    seq: data.seq, correct: player.correct + gained, wrong, recent: data.recent,
    words: Math.max(player.words, Math.min(data.words, player.correct + gained)),
    missed: Math.max(player.missed, Math.min(data.missed, wrong)), // 打錯過的字，不會比按錯的鍵多
    streak: Math.max(player.streak, Math.min(data.streak, player.correct + gained)),
  });
  if (!player.marks.length || now - player.marks.at(-1)[0] >= 2000) player.marks.push([now, player.correct, player.wrong]);

  if (player.down) {
    // 倒下的人打的字不扣魔王血；打對夠多個字就自己復活。
    if (player.words - player.down.wordsAt >= reviveNeed(game)) revive(game, player, 'self', now);
  } else if (gained) {
    player.hitAt = now;
    const attack = 1 + attackBonus(game, player), stun = now < game.stunUntil ? rules.STUN_BONUS : 1, rage = enraged(game) ? rules.RAGE_BONUS : 1;
    const before = game.bossHp;
    game.bossHp = Math.max(0, before - gained * Math.round(UNIT * attack * stun * rage));
    if (before > game.bossHp) game.hits.push({ at: now, seat: player.seat, letters: gained, attack, stun, rage, damage: (before - game.bossHp) / UNIT });
    if (!game.bossHp) return finish(game, 'win', now, ''), { ok: true };
  }
  for (const item of data.done) if (game.phase === 'playing') complete(game, player, item, now);
  return { ok: true };
}

// 從事件開始到現在，打得完這個單字嗎？太快就先不算（之後的進度還會附上同一個編號）。
const tooSoon = (game, word, since, now) => now - since < Math.floor(word.target.length / game.rules.MAX_LETTERS_PER_SECOND * 1000);

// 打完一個事件的單字。同一個人對同一個編號只算一次。
function complete(game, player, { id, took }, now) {
  if (player.down) return;
  const { aim, area } = game;
  if (aim && id === aim.id) {
    if (took > aim.durationMs || aim.helpers.has(player.seat)) return;
    if (tooSoon(game, wordFor(game, player), aim.at, now)) return;
    player.activeAt = now;
    if (player.seat === aim.seat) return resolveAim(game, 'self', now);
    aim.helpers.add(player.seat);
    player.rescues += 1;
    game.stamp += 1;
    const need = rescuersNeeded(game);
    if (need && aim.helpers.size >= need) resolveAim(game, 'rescued', now);
    return;
  }
  if (area && id === area.id) {
    if (area.state !== 'answer' || area.finished.has(player.seat) || took > areaDuration(game, area.kind, player.grade)) return;
    if (tooSoon(game, areaWordFor(game, player), area.answerAt, now)) return;
    player.activeAt = now;
    area.finished.add(player.seat);
    game.stamp += 1;
    if (standing(game).every(other => area.finished.has(other.seat) || other.readySince > area.answerAt)) resolveArea(game, 'done', now);
    return;
  }
  const ghost = [...game.players.values()].find(other => other.down?.id === id);
  if (!ghost || ghost === player || ghost.down.helpers.has(player.seat) || tooSoon(game, saveWordFor(game, ghost, player), ghost.down.at, now)) return;
  player.activeAt = now;
  ghost.down.helpers.add(player.seat);
  player.rescues += 1;
  game.stamp += 1;
  checkSaved(game, ghost, now);
}

// ---------- 倒下與復活 ----------
function hurt(game, player, amount, now) {
  const lost = Math.min(player.hp, amount);
  player.hp -= lost;
  if (lost && !player.hp) {
    const id = ++game.eventId;
    player.down = { id, at: now, seed: (id * 0.754877) % 1, wordsAt: player.words, helpers: new Set() };
  }
  return lost;
}

// 倒下的人自己打對幾個字就復活：沒有別人能幫忙時（只有 1 個人在場，或全部倒下）只要 1 個短字。
// 兩個人一起倒下時各打 3 個字，三年級生 30 秒內打不完。
const aloneNow = game => {
  const online = onlinePlayers(game);
  return online.length === 1 || (online.length > 0 && online.every(player => player.down));
};
export const reviveNeed = game => (aloneNow(game) ? game.rules.SOLO_REVIVE_WORDS : game.rules.REVIVE_WORDS);

export const saversNeeded = (game, ghost) => Math.min(game.rules.SAVERS, standing(game).filter(player => player !== ghost).length);

function checkSaved(game, ghost, now) {
  const need = saversNeeded(game, ghost);
  if (need && ghost.down.helpers.size >= need) revive(game, ghost, 'saved', now);
}

function revive(game, player, how, now) {
  game.lastRevive = { id: player.down.id, seat: player.seat, how, helpers: [...player.down.helpers] };
  player.down = null;
  player.hp = game.rules.REVIVE_HP;
  player.readySince = now;
  player.safeUntil = now + game.rules.REVIVE_SAFE_SECONDS * 1000;
  splitRescue(game);
  game.stamp += 1;
}

// 過半的人同時倒下就開始倒數；救回來就取消。斷線和發呆的人不算。
function checkDoom(game, now) {
  // 倒數進行中，誰在發呆以開始倒數那一刻為準：倒下的人多半沒在按鍵，不能因此掉出名單、讓倒數自己取消。
  const judged = game.doomAt ? game.doomAt - game.rules.DOOM_SECONDS * 1000 : now;
  const counted = onlinePlayers(game).filter(player => !idle(game, player, judged));
  const down = counted.filter(player => player.down).length;
  if (counted.length && down * 2 > counted.length) {
    if (!game.doomAt) {
      game.doomAt = now + game.rules.DOOM_SECONDS * 1000;
      game.stamp += 1;
    } else if (now >= game.doomAt + game.rules.GRACE_SECONDS * 1000) finish(game, 'lose', now, 'down');
  } else if (game.doomAt) {
    game.doomAt = 0;
    game.stamp += 1;
  }
}

// ---------- 瞄準 ----------
const downed = (game, except) => [...game.players.values()].filter(player => player.down && player.online && player !== except);

// 有人被瞄準、又有人倒下時，把站著的人分兩組。分不分在兩件事第一次同時發生時決定，同一次瞄準裡不再改組。
function splitRescue(game) {
  const { aim } = game;
  if (game.phase !== 'playing' || !aim || !downed(game).length) return;
  if (aim.squads === undefined) aim.squads = standing(game).length >= game.rules.SPLIT_MIN_STANDING ? new Map() : null;
  if (!aim.squads) return;
  const fresh = standing(game).filter(player => player.seat !== aim.seat && !aim.squads.has(player.seat));
  // 發呆的人排後面，免得一整組都沒在打字。
  fresh.sort((a, b) => Number(a.activeAt < aim.at - game.rules.IDLE_SECONDS * 1000) - Number(b.activeAt < aim.at - game.rules.IDLE_SECONDS * 1000) || a.seat.localeCompare(b.seat));
  const size = squad => [...aim.squads.values()].filter(value => value === squad).length;
  for (const player of fresh) aim.squads.set(player.seat, size('aim') <= size('ghost') ? 'aim' : 'ghost');
  if (fresh.length) game.stamp += 1; // 分好就馬上告訴大家
}

// 這個人現在該看到哪一種救援：'aim' 被瞄準的人、'ghost' 倒下的人、null 沒有要他做的。做完一種就換另一種，人手不夠也不會卡住。
export function rescueDuty(game, player) {
  const { aim } = game;
  if (player.down || aim?.seat === player.seat) return null;
  const aimOpen = Boolean(aim) && rescuersNeeded(game) > 0 && !aim.helpers.has(player.seat);
  const ghostOpen = downed(game, player).some(ghost => saversNeeded(game, ghost) > 0 && !ghost.down.helpers.has(player.seat));
  if (aimOpen && ghostOpen) return aim.squads?.get(player.seat) ?? 'aim';
  return aimOpen ? 'aim' : ghostOpen ? 'ghost' : null;
}

export function rescuersNeeded(game) {
  if (!game.aim) return 0;
  const others = standing(game).filter(player => player.seat !== game.aim.seat).length;
  return Math.min(game.rules.RESCUERS, others);
}

// 某個人在某個事件要打的字。由事件的亂數和座號決定，中途才進來的人也拿得到。
function wordFrom(list, seed, seat) {
  const spot = (seed + seatNumber(seat) * 0.618034) % 1;
  return list[Math.floor(spot * list.length)];
}
export const wordFor = (game, player) => wordFrom(game.words.short[player.grade], game.aim.seed, player.seat);
export const areaWordFor = (game, player) => wordFrom(game.words[game.area.kind][player.grade], game.area.seed, player.seat);
export const saveWordFor = (game, ghost, player) => wordFrom(game.words.short[player.grade], ghost.down.seed, player.seat);

const levelCut = game => (game.level - 1) * game.rules.LEVEL_SECONDS_CUT;
export const defendDuration = (game, grade) => Math.max(game.rules.MIN_ANSWER_SECONDS, game.rules.DEFEND_SECONDS[grade] - levelCut(game)) * 1000;
export const areaDuration = (game, kind, grade) =>
  (Math.max(game.rules.MIN_ANSWER_SECONDS, game.rules.AREA_SECONDS[grade] - levelCut(game)) + (kind === 'fog' ? game.rules.FOG_EXTRA_SECONDS : 0)) * 1000;

function resolveAim(game, outcome, now) {
  const { aim } = game;
  const target = game.players.get(aim.seat);
  const lost = outcome === 'missed' && hurt(game, target, game.rules.AIM_DAMAGE, now) > 0;
  if (outcome === 'self' || outcome === 'rescued') game.stunUntil = Math.max(game.stunUntil, now + game.rules.STUN_SECONDS * 1000); // 不蓋掉護盾比較長的暈眩
  game.last = { id: aim.id, seat: aim.seat, outcome, lost, helpers: [...aim.helpers] };
  game.aim = null;
  game.quietUntil = now + game.rules.GAP_SECONDS * 1000;
  game.stamp += 1;
}

// 打錯比例最高的人；一樣高就隨機。倒下的人不瞄準。
function pickTarget(game, now, random) {
  const up = standing(game);
  const present = up.filter(player => now >= player.safeUntil); // 剛復活、剛進場的人先不瞄準
  const forced = present.find(player => player.seat === game.forced);
  if (forced) return forced;
  const rate = player => [...player.recent].filter(mark => mark === '0').length / player.recent.length;
  const ready = present.filter(player => player.recent.length >= game.rules.MIN_LETTERS && (up.length === 1 || now >= player.restUntil));
  if (!ready.length) return null;
  const worst = Math.max(...ready.map(rate));
  const choices = ready.filter(player => rate(player) === worst);
  return choices[Math.floor(random() * choices.length)];
}

function startAim(game, now, random) {
  const target = pickTarget(game, now, random);
  if (!target) return false; // 還沒有人符合，下一拍再看
  if (target.seat === game.forced) game.forced = null;
  const durationMs = defendDuration(game, target.grade);
  game.aim = {
    id: ++game.eventId, seat: target.seat, at: now, durationMs, deadline: now + durationMs + game.rules.GRACE_SECONDS * 1000,
    helpers: new Set(), seed: random(),
  };
  game.aimCount += 1;
  game.nextAimAt = now + (enraged(game) ? game.rules.RAGE_AIM_EVERY_SECONDS : game.rules.AIM_EVERY_SECONDS) * 1000;
  target.restUntil = now + game.rules.REST_SECONDS * 1000;
  game.stamp += 1;
  return true;
}

// ---------- 範圍技 ----------
function startArea(game, now, random) {
  if (!standing(game).length) return;
  const kind = AREA_KINDS[game.areaCount % AREA_KINDS.length];
  game.areaCount += 1;
  const answerAt = now + game.rules.AREA_WARN_SECONDS * 1000;
  const longest = Math.max(...standing(game).map(player => areaDuration(game, kind, player.grade)));
  game.area = { id: ++game.eventId, kind, state: 'warn', answerAt, deadline: answerAt + longest + game.rules.GRACE_SECONDS * 1000, finished: new Set(), seed: random() };
  game.nextAreaAt = now + (enraged(game) ? game.rules.RAGE_AREA_EVERY_SECONDS : game.rules.AREA_EVERY_SECONDS) * 1000;
  game.stamp += 1;
}

// outcome：done 照打完的情況扣血；shielded 護盾擋掉，沒有人扣血。
function resolveArea(game, outcome, now) {
  const { area, rules } = game;
  const lost = new Map();
  let passed = true;
  if (outcome === 'done') {
    // 作答開始後才連上或復活的人，沒有完整的時間，不扣他。
    const eligible = standing(game).filter(player => player.readySince <= area.answerAt);
    const counted = eligible.filter(player => !idle(game, player, now));
    passed = counted.filter(player => area.finished.has(player.seat)).length * 10 >= counted.length * rules.AREA_PASS_TENTHS;
    for (const player of eligible) if (!area.finished.has(player.seat)) lost.set(player.seat, hurt(game, player, passed ? game.rules.AREA_DAMAGE : game.rules.AREA_DAMAGE_FAIL, now));
  }
  game.lastArea = { id: area.id, kind: area.kind, outcome, passed, lost, finished: area.finished };
  game.area = null;
  game.quietUntil = now + rules.GAP_SECONDS * 1000;
  game.stamp += 1;
}

// 開護盾：全班每場只有一次，兩個人同時按只有第一個算。
export function shield(game, { conn, round, area }, now) {
  const player = playerByConn(game, conn);
  if (!player || game.phase !== 'playing' || round !== game.round || game.shield.used) return false;
  if (!player.badges.shield || !game.area || game.area.id !== area) return false;
  game.shield = { used: true, by: seatNumber(player.seat), name: seatName(player.seat) };
  resolveArea(game, 'shielded', now);
  // 全班平均；剛好沒有人在線（例如單人場短暫斷線）就照按的人算，免得 0 除以 0。
  const online = onlinePlayers(game), present = online.length ? online : [player];
  const badges = present.reduce((sum, other) => sum + other.badges.shield, 0) / present.length;
  if (game.rules.SHIELD_STUN_SECONDS) game.stunUntil = Math.max(game.stunUntil, now + badges * game.rules.SHIELD_STUN_SECONDS * 1000);
  return true;
}

// ---------- 時間往前走 ----------
export function tick(game, now, random) {
  advance(game, now, random);
  splitRescue(game);
}

function advance(game, now, random) {
  if (game.phase !== 'playing') return;
  const { rules } = game;
  if (game.aim && now > game.aim.deadline) resolveAim(game, 'missed', now);
  if (game.area?.state === 'warn' && now >= game.area.answerAt) {
    game.area.state = 'answer';
    game.stamp += 1;
  }
  if (game.area && now > game.area.deadline) resolveArea(game, 'done', now);
  if (now >= game.endAt) return finish(game, 'lose', now, 'time');
  for (const player of game.players.values()) if (player.down) checkSaved(game, player, now);
  checkDoom(game, now);
  if (game.phase !== 'playing' || game.aim || game.area || now < game.quietUntil) return;
  // 瞄準和範圍技不同時發生；兩個都到時間時，等比較久的先。
  const areaDue = now >= game.nextAreaAt && game.bossHp <= game.bossMax * rules.AREA_FROM;
  const aimDue = now >= game.nextAimAt;
  if (areaDue && (!aimDue || game.nextAreaAt <= game.nextAimAt)) return startArea(game, now, random);
  if (aimDue && !startAim(game, now, random) && areaDue) startArea(game, now, random);
}

// ---------- 結束 ----------
function finish(game, outcome, now, reason) {
  Object.assign(game, { phase: 'over', outcome, reason, aim: null, area: null, forced: null, stunUntil: 0, doomAt: 0, endedAt: now });
  game.result = summarize(game);
  game.stamp += 1;
}

// 並列第一的人（最多三個座號）。
function best(people, score, min) {
  const scored = people.map(player => [player, score(player)]).filter(([, value]) => value !== null && value >= min);
  if (!scored.length) return null;
  const top = Math.max(...scored.map(([, value]) => value));
  return { seats: scored.filter(([, value]) => value === top).map(([player]) => seatNumber(player.seat)).sort((a, b) => a - b).slice(0, 3), value: top };
}

function awards(game, humans) {
  const { rules } = game;
  if (humans.length < rules.AWARD_MIN_PLAYERS) return [];
  const half = (game.startedAt + game.endedAt) / 2;
  const improvement = player => {
    const [, correct = 0, wrong = 0] = player.marks.findLast(([at]) => at <= half) ?? [];
    const later = [player.correct - correct, player.wrong - wrong];
    if (correct + wrong < rules.AWARD_MIN_KEYS || later[0] + later[1] < rules.AWARD_MIN_KEYS) return null;
    const gain = Math.round((later[0] / (later[0] + later[1]) - correct / (correct + wrong)) * 100);
    return gain > 0 ? gain : null;
  };
  return [
    ['rescue', best(humans, player => player.rescues, 1)],
    ['improve', best(humans, improvement, 1)],
    ['streak', best(humans, player => player.streak, rules.AWARD_MIN_STREAK)],
  ].filter(([, winner]) => winner).map(([kind, winner]) => ({ kind, ...winner }));
}

// 一群人平均每人每秒打對幾個字母。
function typingSpeed(game, people) {
  const typed = people.filter(player => player.correct > 0);
  const seconds = typed.reduce((sum, player) => sum + Math.max(1, (game.endedAt - player.activeFrom) / 1000), 0);
  return seconds ? Math.round(typed.reduce((sum, player) => sum + player.correct, 0) / seconds * 100) / 100 : 0;
}

// 照這一場實際打掉的血推算：同一級、「標準」血量的魔王，這一隊一整場打得掉幾隻。
// 傷害裡已經包含徽章和暈眩；狂暴那一段先除掉倍率，再照「整隻魔王的最後一段會狂暴」換算。
export function strength(game) {
  const { rules } = game;
  const seconds = (game.endedAt - game.startedAt) / 1000;
  const dealt = game.hits.reduce((sum, hit) => sum + hit.damage / hit.rage, 0);
  const standard = game.bossMax / UNIT / rules.HP_SCALES[game.scale] * (1 - rules.RAGE_FROM * (1 - 1 / rules.RAGE_BONUS));
  return seconds > 0 ? dealt / seconds * rules.MATCH_SECONDS / standard : 0;
}

// 下一場的「魔王血量」建議用哪一個。只建議，不改老師的設定。
function advice(game, levelUp, withBots) {
  const { rules } = game;
  const order = Object.keys(rules.HP_SCALES).sort((a, b) => rules.HP_SCALES[a] - rules.HP_SCALES[b]);
  const names = rules.HP_SCALE_NAMES;
  const power = strength(game);
  if (game.outcome === 'stopped' || !power) {
    return { scale: game.scale, text: `這一場${game.outcome === 'stopped' ? '提早結束' : '沒有打到魔王'}，下一場先照舊用「${names[game.scale]}」。` };
  }
  // 升級以後同一段血量也會多一點。
  const step = level => 1 + rules.LEVEL_HP_STEP * (level - 1);
  const ready = power * step(game.level) / step(levelUp || game.level);
  const need = game.players.size < rules.ADVICE_SMALL_TEAM ? rules.ADVICE_NEED_SMALL : rules.ADVICE_NEED;
  let scale = order.findLast(key => ready >= rules.HP_SCALES[key] * need) ?? order[0];
  // 剛輸掉就不建議加血量。
  if (game.outcome === 'lose' && order.indexOf(scale) > order.indexOf(game.scale)) scale = game.scale;
  return { scale, text: `下一場的魔王血量建議選「${names[scale]}」（照這一場${withBots ? '全隊（含假同學）' : '全班'}實際打掉的血推算）。` };
}

function summarize(game) {
  const people = [...game.players.values()];
  const humans = people.filter(player => !player.bot && player.correct + player.wrong > 0);
  const leftPercent = game.bossMax ? Math.ceil(game.bossHp / game.bossMax * 100) : 0;
  const speed = typingSpeed(game, humans.length ? humans : people);
  const withBots = people.some(player => player.bot);
  // 倍率不到 1 的兩段（少很多、少一點）打贏不升級。
  const levelUp = game.outcome === 'win' && game.rules.HP_SCALES[game.scale] >= 1 && game.level < game.rules.MAX_LEVEL ? game.level + 1 : 0;
  // 全班正確率：打對的字母 ÷ 打對加打錯，全班加在一起算，不留下任何一個人的數字。
  const right = humans.reduce((sum, player) => sum + player.correct, 0), keys = humans.reduce((sum, player) => sum + player.correct + player.wrong, 0);
  return {
    awards: awards(game, humans),
    // 只有 1、2 個人在場時，畫面不寫「過半的人」。
    few: onlinePlayers(game).length <= 2,
    speed,
    // 有假同學時，畫面要寫明上面的速度只算真人。
    withBots: withBots && humans.length > 0,
    accuracy: humans.length >= game.rules.ACCURACY_MIN_PLAYERS ? Math.round(right / keys * 100) : null,
    leftPercent,
    // 魔王是全隊一起打的，建議看全隊的傷害（試玩時一個大人加一群慢的假同學，只看真人會建議錯）。
    advice: advice(game, levelUp, withBots),
    levelUp,
  };
}

// ---------- 給某一台電腦看的內容 ----------
const remaining = (at, now) => Math.max(0, Math.round((at - now) / 100) * 100);

// 團戰畫面用：每個人一個字母（. 站著、! 正在打、x 倒下、- 不在），照進場順序，開打後順序不變。
// 只說有沒有在打，不說打了多少、打錯多少。
function raidView(game, now) {
  const people = [...game.players.values()], slot = seat => people.findIndex(player => player.seat === seat);
  const { aim, last } = game;
  return {
    party: people.map(player => (!player.online ? '-' : player.down ? 'x' : now - player.hitAt < game.rules.HIT_SHOW_MS ? '!' : '.')).join(''),
    aim: aim ? slot(aim.seat) : -1, aimId: aim?.id ?? 0,
    last: last && { id: last.id, slot: slot(last.seat), outcome: last.outcome },
    // 要標名字的人：倒下的和被瞄準的。
    marks: people.flatMap((player, i) => (player.online && (player.down || player.seat === aim?.seat) ? [[i, seatName(player.seat)]] : [])),
  };
}

// 學生和老師都看得到的部分。只有座號；誰打完、打錯幾個字只給老師畫面（teacherView），不傳給其他學生。
function common(game, now) {
  const present = onlinePlayers(game);
  return {
    phase: game.phase, round: game.round, outcome: game.outcome, reason: game.reason, level: game.level, scale: game.scale,
    bossHp: Math.ceil(game.bossHp / UNIT), bossMax: game.bossMax / UNIT,
    leftMs: game.phase === 'playing' ? remaining(game.endAt, now) : 0,
    stunned: now < game.stunUntil,
    enraged: enraged(game),
    doomMs: game.doomAt ? Math.max(1, remaining(game.doomAt, now)) : 0,
    downCount: present.filter(player => player.down).length,
    present: present.length,
    raid: game.phase === 'playing' ? raidView(game, now) : null,
    shield: { ...game.shield },
    classBonus: classBonus(game),
    // 這一場（等待時是老師目前選的）的設定：畫面上的徽章說明和秒數都照這裡寫。
    setting: {
      style: game.style, tension: game.tension, styleName: STYLES[game.style].name, tensionName: TENSIONS[game.tension].name,
      attack: Math.round(game.rules.BADGE_ATTACK * 100), heartHp: game.rules.BADGE_HEARTS_PER,
      defend: game.rules.DEFEND_SECONDS.三年級, area: game.rules.AREA_SECONDS.三年級, // 各年級同一個數字
      heartAttack: Math.round(game.rules.BADGE_HEART_ATTACK * 100), shieldStuns: game.rules.SHIELD_STUN_SECONDS > 0,
    },
  };
}

export function view(game, conn, now) {
  const me = playerByConn(game, conn);
  if (!me) return null;
  const { aim, area, rules, lastArea, lastRevive } = game;
  const pickWord = item => ({ grade: item.grade, word: item.word });
  const ghosts = downed(game, me).sort((a, b) => a.down.at - b.down.at);
  return {
    ...common(game, now),
    humans: onlinePlayers(game).filter(player => !player.bot).map(player => seatNumber(player.seat)).sort((a, b) => a - b),
    me: {
      number: seatNumber(me.seat), slot: [...game.players.keys()].indexOf(me.seat), grade: me.grade, hp: me.hp, maxHp: maxHp(game, me),
      attack: Math.round(attackBonus(game, me) * 100), canShield: me.badges.shield > 0,
      seq: me.seq, correct: me.claimed, wrong: me.wrong, recent: me.recent, words: me.words, missed: me.missed, streak: me.streak,
      activeMs: Math.max(0, remaining(game.phase === 'over' ? game.endedAt : now, me.activeFrom)),
      forced: game.forced === me.seat, defendMs: defendDuration(game, me.grade),
      duty: game.phase === 'playing' ? rescueDuty(game, me) : null, intro: now < me.introUntil,
      defendSeconds: game.rules.DEFEND_SECONDS[me.grade], areaSeconds: game.rules.AREA_SECONDS[me.grade],
      down: me.down && {
        id: me.down.id, reviveLeft: Math.max(0, reviveNeed(game) - (me.words - me.down.wordsAt)), helped: me.down.helpers.size, need: saversNeeded(game, me),
        // 沒有人能幫忙：換上一個短字，打完就站起來。
        word: aloneNow(game) ? pickWord(wordFrom(game.words.short[me.grade], me.down.seed, me.seat)) : null,
      },
    },
    aim: aim && {
      id: aim.id, number: seatNumber(aim.seat), name: seatName(aim.seat), mine: aim.seat === me.seat, durationMs: aim.durationMs,
      leftMs: remaining(aim.deadline - rules.GRACE_SECONDS * 1000, now),
      helped: aim.helpers.size, need: rescuersNeeded(game), iHelped: aim.helpers.has(me.seat),
      word: pickWord(wordFor(game, me)),
    },
    area: area && {
      id: area.id, kind: area.kind, state: area.state,
      warnMs: remaining(area.answerAt, now),
      durationMs: areaDuration(game, area.kind, me.grade),
      leftMs: remaining(area.answerAt + areaDuration(game, area.kind, me.grade), now),
      iDone: area.finished.has(me.seat),
      word: pickWord(areaWordFor(game, me)),
    },
    ghosts: ghosts.map(ghost => ({
      id: ghost.down.id, number: seatNumber(ghost.seat), name: seatName(ghost.seat), helped: ghost.down.helpers.size, need: saversNeeded(game, ghost),
      iHelped: ghost.down.helpers.has(me.seat), word: pickWord(saveWordFor(game, ghost, me)),
    })),
    last: game.last && {
      id: game.last.id, number: seatNumber(game.last.seat), name: seatName(game.last.seat), mine: game.last.seat === me.seat,
      outcome: game.last.outcome, lost: game.last.lost, iHelped: game.last.helpers.includes(me.seat),
    },
    lastArea: lastArea && {
      id: lastArea.id, kind: lastArea.kind, outcome: lastArea.outcome, passed: lastArea.passed,
      lost: lastArea.lost.get(me.seat) ?? 0, finished: lastArea.finished.has(me.seat),
    },
    lastRevive: lastRevive && {
      id: lastRevive.id, number: seatNumber(lastRevive.seat), name: seatName(lastRevive.seat), mine: lastRevive.seat === me.seat, how: lastRevive.how,
      iHelped: lastRevive.helpers.includes(me.seat),
    },
    result: game.result && { awards: game.result.awards, leftPercent: game.result.leftPercent, few: game.result.few },
  };
}

// 老師的畫面（可以投影）。
export function teacherView(game, now) {
  const { aim, area } = game;
  const people = [...game.players.values()].sort((a, b) => a.seat.localeCompare(b.seat));
  return {
    ...common(game, now),
    classCode: game.phase === 'lobby' ? classCodeOf(game) : game.classCode,
    players: people.map(player => ({
      seat: player.seat, code: player.bot ? '' : player.seat.slice(0, 3), number: seatNumber(player.seat), bot: player.bot, online: player.online, down: Boolean(player.down),
      ...(player.bot ? {} : { words: player.words, missed: player.missed }), // 老師按開才看得到
    })),
    aim: aim && { number: seatNumber(aim.seat), name: seatName(aim.seat), leftMs: remaining(aim.deadline - game.rules.GRACE_SECONDS * 1000, now), helped: aim.helpers.size, need: rescuersNeeded(game) },
    area: area && {
      kind: area.kind, state: area.state, warnMs: remaining(area.answerAt, now), leftMs: remaining(area.deadline - game.rules.GRACE_SECONDS * 1000, now),
      done: area.finished.size, total: standing(game).length,
    },
    // 老師選等級時，詳細說明照那一級寫秒數。
    answer: { cut: game.rules.LEVEL_SECONDS_CUT, least: game.rules.MIN_ANSWER_SECONDS, fogExtra: game.rules.FOG_EXTRA_SECONDS },
    lastArea: game.lastArea && { id: game.lastArea.id, kind: game.lastArea.kind, outcome: game.lastArea.outcome, passed: game.lastArea.passed },
    result: game.result && { ...game.result },
  };
}
