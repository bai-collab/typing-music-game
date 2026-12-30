import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../rules.mjs';

const WORDS = ['三年級', '四年級', '五年級', '六年級'].flatMap(grade =>
  ['cat', 'dog', 'sun', 'a/an', 'yo-yo', 'elephant', 'post office'].map(word => ({ grade, word, target: word, pic: word === 'cat' || word === 'elephant' })));
const random = () => 0.5;
// 行為測試用固定的數字建場：之後依模擬或試玩調難度，這些測試不會跟著壞。
const FIXED = {
  // 2026-12 調難度前的舊數字：下面標「固定測試數字」的測試照它寫。實際用的數字在 rules.mjs 的表，另外有測試。
  LEVEL_HP_STEP: 0.25, HP_SMALL: [], DEFEND_SECONDS: { 三年級: 8, 四年級: 8, 五年級: 6, 六年級: 6, all: 8 },
  AREA_SECONDS: { 三年級: 12, 四年級: 12, 五年級: 9, 六年級: 9, all: 12 }, FOG_WORD: [3, 5],
  BADGE_ATTACK: 0.05, BADGE_HEARTS_PER: 1, BADGE_HEART_ATTACK: 0, SHIELD_STUN_SECONDS: 0, SPEEDS: { slow: 0.5, normal: 1, fast: 2 },
  HP_PER_PLAYER: { 三年級: 120, 四年級: 160, 五年級: 210, 六年級: 270, all: 120 },
  ADVICE_SMALL_TEAM: 0, // 下面的建議測試用同一個門檻；人少的門檻另外測
  AREA_EVERY_SECONDS: 30, RAGE_AIM_EVERY_SECONDS: 15, RAGE_AREA_EVERY_SECONDS: 22, LONG_WORD: [5, 8],
  MAX_LETTERS_PER_SECOND: 1e6, // 這些測試會一次送很多字母快轉；速度上限另外用正式數字測
};

// 一場對戰的小幫手：seats 裡每個人都進場並連上。
function room(count = 1, { grade = '三年級', options = {}, begin = true, base = FIXED } = {}) {
  const game = rules.createGame(WORDS, { ...base, ...options });
  const people = Array.from({ length: count }, (_, i) => {
    const seat = `301${String(i + 1).padStart(2, '0')}`;
    const person = { seat, conn: `conn-${i + 1}`, seq: 0, correct: 0, wrong: 0, recent: '', words: 0, missed: 0, streak: 0, done: [] };
    assert.equal(rules.join(game, { seat, token: `token000${i}`, grade, conn: person.conn }, 0).ok, true);
    rules.setOnline(game, person.conn, true, 0);
    return person;
  });
  const message = p => ({ conn: p.conn, round: game.round, seq: p.seq, correct: p.correct, wrong: p.wrong, recent: p.recent,
    words: p.words, missed: p.missed, streak: p.streak, done: p.done });
  // 打 right 個對的、miss 個錯的，送出一次進度。
  const type = (p, right, now, miss = 0) => {
    p.correct += right;
    p.wrong += miss;
    p.recent = (p.recent + '1'.repeat(right) + '0'.repeat(miss)).slice(-30);
    p.seq += 1;
    return rules.report(game, message(p), now, random);
  };
  // 打完某個事件（沒指定就是現在的瞄準）的單字。
  const finish = (p, now, took = 3000, id = game.aim?.id) => {
    p.done = [...p.done, { id, took }].slice(-6);
    return type(p, 3, now);
  };
  const start = (now = 0, bots = 0, extra = {}) => rules.start(game, { round: game.round, bots, speed: 'normal', ...extra }, now);
  if (begin) assert.equal(start(), true);
  return { game, people, type, finish, start, message };
}
const UNIT = 1000; // 規則裡一個字母的血量單位
const hpLost = game => (game.bossMax - game.bossHp) / UNIT;

test('同一份進度送 10 次、順序打亂、舊的晚到，魔王血量和只送一次相同', () => {
  const once = room(1);
  once.type(once.people[0], 5, 100);
  once.type(once.people[0], 7, 200);
  once.type(once.people[0], 2, 300);
  const messy = room(1);
  const p = messy.people[0];
  const packets = [[1, 5], [2, 12], [3, 14]].map(([seq, correct]) => ({ ...messy.message(p), seq, correct, recent: '1'.repeat(correct) }));
  for (const packet of [packets[1], packets[0], packets[2], packets[0], packets[1]]) {
    for (let i = 0; i < 10; i += 1) rules.report(messy.game, packet, 400, random);
  }
  assert.equal(hpLost(once.game), 14);
  assert.equal(hpLost(messy.game), 14);
});

test('本人和 3 個同學同時打完，只算擋下一次，暈眩也只開一次', () => {
  const { game, people, type, finish } = room(5);
  people.forEach(p => type(p, 10, 1000, p === people[0] ? 5 : 0));
  rules.tick(game, 20000, random);
  assert.equal(game.aim.seat, people[0].seat);
  const id = game.aim.id;
  finish(people[0], 23000);
  const stunUntil = game.stunUntil, stamp = game.stamp;
  for (const helper of people.slice(1, 4)) finish(helper, 23000, 3000, id);
  assert.equal(game.aim, null);
  assert.equal(game.last.outcome, 'self');
  assert.equal(game.stunUntil, stunUntil);
  assert.equal(game.stamp, stamp);
  assert.equal(game.players.get(people[0].seat).hp, 5);
});

test('3 個同學打完救援單字就擋下；同一人重送不會算兩次', () => {
  const { game, people, type, finish } = room(5);
  people.forEach(p => type(p, 10, 1000, p === people[0] ? 5 : 0));
  rules.tick(game, 20000, random);
  finish(people[1], 22000);
  for (let i = 0; i < 10; i += 1) type(people[1], 0, 22100);
  assert.equal(game.aim.helpers.size, 1);
  finish(people[2], 22500);
  finish(people[3], 23000);
  assert.equal(game.last.outcome, 'rescued');
  assert.equal(game.players.get(people[0].seat).hp, 5);
});

test('擋下後魔王暈 3 秒，傷害加倍', () => {
  const { game, people, type, finish } = room(1);
  type(people[0], 10, 1000);
  rules.tick(game, 20000, random);
  finish(people[0], 23000);
  let before = hpLost(game);
  type(people[0], 4, 25000);
  assert.equal(hpLost(game) - before, 8);
  before = hpLost(game);
  type(people[0], 4, 26100);
  assert.equal(hpLost(game) - before, 4);
});

test('來回各慢 0.8 秒、準時打完仍算擋下；真的超時算失敗', () => {
  const play = (took, arrive) => {
    const match = room(1);
    match.type(match.people[0], 10, 1000);
    rules.tick(match.game, 20000, random); // 20000 時送出瞄準
    match.finish(match.people[0], 20000 + arrive, took, match.game.aim.id);
    rules.tick(match.game, 40000, random);
    return match.game;
  };
  assert.equal(play(8000, 800 + 8000 + 800).last.outcome, 'self'); // 三年級 8 秒
  const late = play(8000, 10100);                                  // 超過 8 秒加 2 秒緩衝才送到
  assert.equal(late.last.outcome, 'missed');
  assert.equal(late.players.get('30101').hp, 4);
  assert.equal(play(9000, 9000).last.outcome, 'missed');           // 沒有延遲，但慢 1 秒打完
});

test('固定測試數字：五、六年級作答 6 秒，魔王血量按年級', () => {
  for (const [grade, seconds, hp] of [['三年級', 8, 120], ['四年級', 8, 160], ['五年級', 6, 210], ['六年級', 6, 270], ['all', 8, 120]]) {
    const { game, people, type } = room(1, { grade });
    assert.equal(game.bossMax / UNIT, hp);
    type(people[0], 10, 1000);
    rules.tick(game, 20000, random);
    assert.equal(game.aim.durationMs, seconds * 1000);
  }
});

test('防禦單字只取本年級、4 個字母以內、只有字母', () => {
  const game = rules.createGame(WORDS, FIXED);
  for (const grade of rules.GRADES) {
    for (const item of game.words.short[grade]) {
      assert.match(item.target, /^[a-z]{1,4}$/i);
      if (grade !== 'all') assert.equal(item.grade, grade);
    }
    assert.ok(game.words.short[grade].length);
  }
});

test('打錯比例最高的人先被瞄準；打不到 10 個字母不瞄準', () => {
  const { game, people, type } = room(3);
  type(people[0], 7, 1000, 2);  // 打錯很多，但只有 9 個字母
  type(people[1], 18, 1000, 2); // 10% 打錯
  type(people[2], 12, 1000, 8); // 40% 打錯
  rules.tick(game, 20000, random);
  assert.equal(game.aim.seat, people[2].seat);
  const few = room(1);
  few.type(few.people[0], 0, 1000, 9);
  rules.tick(few.game, 20000, random);
  assert.equal(few.game.aim, null);
  few.type(few.people[0], 1, 21000);
  rules.tick(few.game, 21100, random);
  assert.ok(few.game.aim);
});

test('被瞄準過的人 45 秒內不會再被瞄準', () => {
  const { game, people, type } = room(3, { options: { AIM_EVERY_SECONDS: 10 } });
  type(people[0], 0, 1000, 20);  // 全錯
  type(people[1], 10, 1000, 10); // 一半
  type(people[2], 20, 1000);     // 全對
  const aimed = [];
  for (let now = 0; now <= 70000; now += 100) {
    const before = game.aimCount;
    rules.tick(game, now, random);
    if (game.aimCount !== before) aimed.push([now, game.aim.seat]);
  }
  assert.deepEqual(aimed.slice(0, 3).map(([, seat]) => seat), ['30101', '30102', '30103']);
  const first = aimed.filter(([, seat]) => seat === '30101');
  assert.ok(first.length >= 2);
  assert.ok(first[1][0] - first[0][0] >= 45000);
});

test('1、2、3、4 人時的救援人數；只有 1 人時不休息、不會卡住', () => {
  for (const [count, need] of [[1, 0], [2, 1], [3, 2], [4, 3], [6, 3]]) {
    const { game, people, type } = room(count);
    type(people[0], 0, 1000, 20);
    rules.tick(game, 20000, random);
    assert.equal(rules.rescuersNeeded(game), need, `${count} 人`);
  }
  const solo = room(1);
  solo.type(solo.people[0], 10, 1000);
  for (let now = 0; now <= 65000; now += 100) rules.tick(solo.game, now, random);
  assert.equal(solo.game.aimCount, 3); // 20、40、60 秒
});

test('兩個人時，一個同學打完就救到', () => {
  const { game, people, type, finish } = room(2);
  type(people[0], 0, 1000, 20);
  rules.tick(game, 20000, random);
  finish(people[1], 23000);
  assert.equal(game.last.outcome, 'rescued');
});

test('重新整理後接續：之前的不重算，新打的有效，舊連線晚到不計算', () => {
  const { game, people, type, message } = room(1);
  const p = people[0];
  type(p, 12, 1000);
  const oldMessage = { ...message(p), seq: 99, correct: 50 };
  rules.setOnline(game, p.conn, false, 2000);
  assert.equal(rules.join(game, { seat: p.seat, token: 'token0000', grade: 'all', conn: 'conn-new' }, 2500).ok, true);
  rules.setOnline(game, 'conn-new', true, 2500);
  const me = rules.view(game, 'conn-new', 2500).me;
  assert.equal(me.correct, 12);
  assert.equal(me.grade, '三年級'); // 開打後年級鎖住
  assert.equal(rules.report(game, oldMessage, 3000, random).reason, 'unknown');
  assert.equal(hpLost(game), 12);
  Object.assign(p, { conn: 'conn-new', seq: me.seq, correct: me.correct });
  type(p, 1, 3500);
  assert.equal(hpLost(game), 13);
});

test('同座號在線時拒絕；斷線 10 秒後別台才能接手；同一個分頁馬上可以', () => {
  const { game, people } = room(1);
  const other = (now, conn) => rules.join(game, { seat: people[0].seat, token: 'otherother', grade: '三年級', conn }, now);
  assert.equal(other(1000, 'x1').reason, 'busy');
  rules.setOnline(game, people[0].conn, false, 5000);
  assert.equal(other(14999, 'x2').reason, 'busy');
  assert.equal(other(15000, 'x3').ok, true);
  assert.equal(rules.join(game, { seat: people[0].seat, token: 'otherother', grade: '三年級', conn: 'x4' }, 15001).ok, true);
});

test('開始連按兩次只開一場；再打一場連按兩次只加一場', () => {
  const { game, people, start, type } = room(2, { begin: false });
  assert.equal(start(0), true);
  type(people[0], 5, 100);
  assert.equal(rules.start(game, { round: 1, bots: 0, speed: 'normal' }, 200), false);
  assert.equal(hpLost(game), 5);
  assert.equal(game.startedAt, 0);
  type(people[0], 235, 300);
  assert.equal(game.outcome, 'win');
  assert.equal(rules.again(game, { round: 1 }, 400), true);
  assert.equal(rules.again(game, { round: 1 }, 400), false);
  assert.equal(game.round, 2);
  assert.equal(game.phase, 'lobby');
});

test('被瞄準的人斷線就取消', () => {
  const { game, people, type } = room(2);
  type(people[0], 0, 1000, 20);
  rules.tick(game, 20000, random);
  rules.setOnline(game, people[0].conn, false, 21000);
  assert.equal(game.aim, null);
  assert.equal(game.last.outcome, 'canceled');
});

test('沒擋下扣 1 格血，扣完就倒下；時間到沒打倒是魔王贏', () => {
  const { game, people, type } = room(1);
  type(people[0], 10, 1000);
  for (let now = 1000; now < 300000; now += 500) rules.tick(game, now, random);
  assert.equal(game.players.get(people[0].seat).hp, 0);
  assert.ok(game.players.get(people[0].seat).down);
  assert.equal(game.phase, 'playing'); // 這個人早就超過 30 秒沒按鍵，不算進「過半倒下」
  rules.tick(game, 300000, random);
  assert.equal(game.outcome, 'lose');
  assert.equal(game.reason, 'time');
  assert.equal(game.bossHp / UNIT, 110);
  type(people[0], 500, 300100);
  assert.equal(game.bossHp / UNIT, 110); // 結束後不再扣
});

test('傳給別人的內容只有座號，沒有別人的打錯次數', () => {
  const { game, people, type } = room(2);
  type(people[0], 3, 1000, 17);
  rules.tick(game, 20000, random);
  const text = JSON.stringify(rules.view(game, people[1].conn, 20000));
  assert.ok(!text.includes('00000000000000000'));
  assert.ok(!text.includes('30101'));
});

test('開打後才進來的人可以直接加入，魔王血量不變，打的字照樣扣血', () => {
  const { game } = room(1);
  assert.equal(rules.join(game, { seat: '30130', token: 'latelate', grade: '三年級', conn: 'late' }, 5000).ok, true);
  rules.setOnline(game, 'late', true, 5000);
  assert.equal(game.bossMax / UNIT, 120);
  rules.report(game, { conn: 'late', round: 1, seq: 1, correct: 4, wrong: 0, recent: '1111', words: 1, missed: 0, streak: 4, done: [] }, 6000, random);
  assert.equal(game.bossHp / UNIT, 116);
});

test('格式不對的進度不收', () => {
  const { game, people, message } = room(1);
  for (const bad of [{ correct: -1 }, { correct: 1.5 }, { recent: '0x' }, { recent: '1'.repeat(31) }, { seq: 1e9 }, { words: -1 }, { streak: 'x' },
    { done: 0 }, { done: [{ id: 1 }] }, { done: [null] }, { done: Array(7).fill({ id: 1, took: 1 }) }]) {
    assert.equal(rules.report(game, { ...message(people[0]), seq: 1, ...bad }, 100, random).reason, 'format');
  }
  assert.equal(hpLost(game), 0);
});

test('救援途中有人斷線，需要的人數變少而且已經夠了，就算救到', () => {
  const { game, people, type, finish } = room(4);
  people.forEach(p => type(p, 10, 1000, p === people[0] ? 5 : 0));
  rules.tick(game, 20000, random);
  finish(people[1], 23000);
  finish(people[2], 23000);
  assert.ok(game.aim); // 4 人在場要 3 個人救
  rules.setOnline(game, people[3].conn, false, 24000);
  assert.equal(game.last.outcome, 'rescued');
  assert.equal(game.players.get(people[0].seat).hp, 5);
});

test('救援途中有人斷線，但還沒有人打完，瞄準照常進行', () => {
  const { game, people, type } = room(2);
  people.forEach(p => type(p, 10, 1000, p === people[0] ? 5 : 0));
  rules.tick(game, 20000, random);
  rules.setOnline(game, people[1].conn, false, 21000);
  assert.ok(game.aim);
});

test('假同學叫「假同學 1」、代號不是座號：同號的真人進場是新的一個人，不會和假同學混在一起', () => {
  const { game, people, type, start } = room(1, { begin: false });
  start(0, 3);
  const bots = [...game.players.values()].filter(one => one.bot);
  assert.deepEqual(bots.map(one => [one.seat, rules.seatName(one.seat)]), [['bot01', '假同學 1'], ['bot02', '假同學 2'], ['bot03', '假同學 3']]);
  assert.equal(rules.join(game, { seat: 'bot01', token: 'tokenfake', grade: '三年級', conn: 'fake' }, 100).ok, false, '外面冒充不了假同學');
  const bossHp = game.bossHp;
  assert.equal(rules.join(game, { seat: '30102', token: 'tokenreal', grade: '三年級', conn: 'conn-real' }, 60000).ok, true);
  assert.equal(game.players.size, 5);
  assert.equal(game.players.get('bot01').bot, true);
  assert.equal(game.bossHp, bossHp);
  // 畫面上拿到的是名字：真人寫「幾號」，假同學寫「假同學幾」。
  game.players.get('bot02').recent = '0000000000';
  type(people[0], 10, 100);
  game.forced = 'bot02';
  game.nextAimAt = 200;
  rules.tick(game, 200, random);
  assert.equal(rules.view(game, people[0].conn, 300).aim.name, '假同學 2');
  assert.equal(rules.teacherView(game, 300).aim.name, '假同學 2');
  assert.equal(rules.seatName(people[0].seat), '1 號');
});

// ====================== 範圍技、倒下、徽章、狂暴、等級、獎項 ======================

const at = (game, share) => { game.bossHp = Math.round(game.bossMax * share); };
const player = (game, person) => game.players.get(person.seat);
// 讓魔王血量掉到指定比例、馬上放一次範圍技；回傳作答開始的時刻。
function cast(game, now, share = 0.8) {
  at(game, share);
  Object.assign(game, { nextAreaAt: now, nextAimAt: now + 100000, quietUntil: 0 });
  rules.tick(game, now, random);
  assert.ok(game.area, '範圍技應該開始預告');
  rules.tick(game, now + 5000, random);
  assert.equal(game.area.state, 'answer');
  return now + 5000;
}
// 讓某個人只剩 0 格血：瞄準他、沒人打完。回傳倒下的時刻。
function knock(match, person, now) {
  const { game } = match;
  player(game, person).hp = 1;
  Object.assign(game, { aim: null, area: null, forced: person.seat, nextAimAt: now, quietUntil: 0 });
  rules.tick(game, now, random);
  assert.equal(game.aim.seat, person.seat);
  const later = game.aim.deadline + 1;
  rules.tick(game, later, random);
  assert.ok(player(game, person).down, '應該倒下');
  return later;
}

test('固定測試數字：範圍技在血量 85% 以下才有，每 30 秒一次，預告 5 秒，火焰、冰凍、黑霧輪流', () => {
  const { game, people, type } = room(1);
  type(people[0], 10, 100);
  game.nextAimAt = 1e9;
  at(game, 0.86);
  rules.tick(game, 1000, random);
  assert.equal(game.area, null, '86% 還不放');
  at(game, 0.85);
  const seen = [];
  for (let now = 1100; now <= 100000; now += 100) {
    const before = game.areaCount;
    rules.tick(game, now, random);
    if (game.areaCount !== before) seen.push([now, game.area.kind, game.area.state, game.area.answerAt - now]);
  }
  assert.deepEqual(seen.map(([, kind]) => kind), ['fire', 'ice', 'fog', 'fire']);
  assert.ok(seen.every(([, , state, warn]) => state === 'warn' && warn === 5000));
  assert.deepEqual(seen.slice(1).map(([time], i) => time - seen[i][0]), [30000, 30000, 30000]);
});

test('瞄準和範圍技不會同時發生，一整場兩種都一直有', () => {
  const { game, people, type } = room(3, { options: { MATCH_SECONDS: 300 } });
  people.forEach(p => type(p, 10, 100));
  let aims = 0, areas = 0;
  for (let now = 200; now < 299000; now += 100) {
    if (now % 10000 === 0) people.forEach(p => type(p, 0, now, 1)); // 有在打字，不算發呆
    game.players.forEach(p => { p.hp = 5; p.down = null; });
    at(game, 0.6);
    rules.tick(game, now, random);
    assert.ok(!(game.aim && game.area), `${now} 同時出現`);
    aims = game.aimCount;
    areas = game.areaCount;
  }
  assert.ok(areas >= 8 && areas <= 11, `範圍技 ${areas} 次`);
  assert.ok(aims >= 7, `瞄準 ${aims} 次`);
});

test('固定測試數字：範圍技作答三四年級 12 秒、五六年級 9 秒、黑霧多 4 秒；每升一級少半秒，最短 5 秒', () => {
  const { game } = room(1);
  for (const [grade, seconds] of [['三年級', 12], ['四年級', 12], ['五年級', 9], ['六年級', 9]]) {
    assert.equal(rules.areaDuration(game, 'fire', grade), seconds * 1000);
    assert.equal(rules.areaDuration(game, 'fog', grade), (seconds + 4) * 1000);
  }
  game.level = 3;
  assert.equal(rules.areaDuration(game, 'ice', '三年級'), 11000);
  assert.equal(rules.defendDuration(game, '五年級'), 5000);
  game.level = 10;
  assert.equal(rules.defendDuration(game, '三年級'), 5000);
  assert.equal(rules.areaDuration(game, 'fire', '六年級'), 5000);
});

test('三種範圍技各挑各的字：火焰短字、冰凍長字、黑霧只挑有圖的字', () => {
  const { game } = room(1);
  assert.ok(game.words.fire['三年級'].every(item => item.target.length <= 4));
  assert.ok(game.words.ice['三年級'].every(item => item.target.length >= 5));
  assert.ok(game.words.fog['三年級'].every(item => item.pic));
  assert.deepEqual(game.words.fog['三年級'].map(item => item.word), ['cat']);
});

test('打完的人不扣血；八成打完沒打完的扣 1 格，不到八成扣 2 格（1、2、5、30 人）', () => {
  for (const [count, done, lose] of [[1, 1, 0], [1, 0, 2], [2, 1, 2], [2, 2, 0], [5, 4, 1], [5, 3, 2], [30, 24, 1], [30, 23, 2]]) {
    const match = room(count);
    const { game, people, type, finish } = match;
    people.forEach(p => type(p, 1, 100));
    const answer = cast(game, 1000);
    const id = game.area.id;
    people.slice(0, done).forEach(p => finish(p, answer + 3000, 3000, id));
    rules.tick(game, answer + 14001, random);
    assert.equal(game.area, null);
    const hp = people.map(p => player(game, p).hp);
    assert.deepEqual(hp, people.map((_, i) => (i < done ? 5 : 5 - lose)), `${count} 人打完 ${done} 人`);
  }
});

test('全部打完就提早結束；超過時限打完不算；同一人重送只算一次', () => {
  const { game, people, type, finish } = room(3);
  people.forEach(p => type(p, 1, 100));
  const answer = cast(game, 1000);
  const id = game.area.id;
  finish(people[0], answer + 2000, 2000, id);
  for (let i = 0; i < 5; i += 1) type(people[0], 0, answer + 2100);
  assert.equal(game.area.finished.size, 1);
  finish(people[1], answer + 13000, 12500, id); // 超過 12 秒
  assert.equal(game.area.finished.size, 1);
  finish(people[1], answer + 13100, 11900, id);
  finish(people[2], answer + 13200, 11000, id);
  assert.equal(game.area, null);
  assert.equal(game.lastArea.outcome, 'done');
  assert.deepEqual([...game.players.values()].map(p => p.hp), [5, 5, 5]);
});

test('發呆 30 秒、斷線、作答開始後才進來的人，不算進八成；斷線和晚到的不扣血', () => {
  const match = room(5);
  const { game, people, type, finish } = match;
  people.forEach(p => type(p, 1, 100));
  people.slice(0, 2).forEach(p => type(p, 1, 40000)); // 只有前兩個人最近有打字
  rules.setOnline(game, people[2].conn, false, 40500);
  const answer = cast(game, 41000);
  const id = game.area.id;
  assert.equal(rules.join(game, { seat: '30130', token: 'latelate', grade: '三年級', conn: 'late' }, answer + 500).ok, true);
  rules.setOnline(game, 'late', true, answer + 500);
  finish(people[0], answer + 2000, 2000, id);
  finish(people[1], answer + 2000, 2000, id);
  rules.tick(game, answer + 14001, random);
  assert.equal(game.lastArea.passed, true); // 算進八成的只有前兩個人
  assert.deepEqual([...game.players.values()].map(p => p.hp), [5, 5, 5, 4, 4, 5]);
});

test('倒下的人打的字不扣魔王血、不被瞄準；自己打對 3 個字帶 2 格血復活', () => {
  const match = room(3);
  const { game, people, type, message } = match;
  const p = people[0];
  p.words = 2; // 倒下前就打完 2 個字，不能算進復活
  people.forEach(person => type(person, 10, 100));
  const now = knock(match, p, 1000);
  const before = game.bossHp;
  p.words += 2;
  type(p, 8, now + 1000);
  assert.equal(game.bossHp, before, '幽靈打的字不扣血');
  assert.equal(player(game, p).hp, 0);
  game.forced = p.seat;
  Object.assign(game, { nextAimAt: now + 1000, quietUntil: 0 });
  rules.tick(game, now + 1100, random);
  assert.notEqual(game.aim?.seat, p.seat, '幽靈不瞄準');
  game.aim = null;
  p.words += 1;
  type(p, 3, now + 2000);
  assert.equal(player(game, p).hp, 2);
  assert.equal(player(game, p).down, null);
  assert.equal(game.lastRevive.how, 'self');
  rules.report(game, message(p), now + 2100, random); // 重送
  assert.equal(player(game, p).hp, 2);
  type(p, 2, now + 2500);
  assert.equal(before - game.bossHp, 2000, '復活後的字照樣扣血');
});

test('2 個同學按 Enter 打完救援單字就救活；只有 2 人時 1 個就夠；重送只算一次', () => {
  for (const [count, need] of [[2, 1], [3, 2], [6, 2], [30, 2]]) {
    const match = room(count);
    const { game, people, type, finish } = match;
    people.forEach(p => type(p, 10, 100));
    const now = knock(match, people[0], 1000);
    const ghost = player(game, people[0]);
    const id = ghost.down.id;
    assert.equal(rules.saversNeeded(game, ghost), need, `${count} 人`);
    finish(people[1], now + 1000, 3000, id);
    if (need === 2) {
      for (let i = 0; i < 5; i += 1) type(people[1], 0, now + 1100);
      assert.equal(ghost.hp, 0, '同一個人不能救兩次');
      finish(people[2], now + 2000, 3000, id);
    }
    assert.equal(ghost.hp, 2);
    assert.equal(game.players.get(people[1].seat).rescues, 1);
  }
});

test('只有 1 人倒下不會卡住：打完 1 個短字就回來，不打就在倒數完輸掉', () => {
  const alive = room(1);
  alive.type(alive.people[0], 10, 100);
  let now = knock(alive, alive.people[0], 1000);
  rules.tick(alive.game, now + 100, random);
  assert.ok(alive.game.doomAt);
  alive.people[0].words = 1;
  alive.type(alive.people[0], 3, now + 8000);
  rules.tick(alive.game, now + 8100, random);
  assert.equal(alive.game.doomAt, 0);
  assert.equal(alive.game.phase, 'playing');
  const lost = room(1);
  lost.type(lost.people[0], 10, 100);
  now = knock(lost, lost.people[0], 1000);
  for (let t = now; t < now + 29000; t += 100) rules.tick(lost.game, t, random);
  assert.equal(lost.game.phase, 'playing', '倒數 30 秒還沒到');
  for (let t = now + 29000; t < now + 33000; t += 100) rules.tick(lost.game, t, random);
  assert.equal(lost.game.outcome, 'lose');
  assert.equal(lost.game.reason, 'down');
});

test('過半同時倒下才開始倒數（2、3、30 人），救回來就取消；發呆和斷線的人不算', () => {
  for (const [count, down, doom] of [[2, 1, false], [2, 2, true], [3, 1, false], [3, 2, true], [30, 15, false], [30, 16, true]]) {
    const match = room(count);
    const { game, people, type } = match;
    people.forEach(p => type(p, 1, 100));
    people.slice(0, down).forEach(p => { player(game, p).hp = 0; player(game, p).down = { id: ++game.eventId, at: 100, seed: 0.1, wordsAt: 0, helpers: new Set() }; });
    rules.tick(game, 200, random);
    assert.equal(Boolean(game.doomAt), doom, `${count} 人倒 ${down} 人`);
    if (!doom) continue;
    rules.tick(game, 10000, random);
    assert.equal(game.phase, 'playing', '10 秒內不會輸');
    for (const p of people.slice(0, down)) { player(game, p).down = null; player(game, p).hp = 2; }
    rules.tick(game, 10100, random);
    assert.equal(game.doomAt, 0, '救回來就取消');
  }
  const match = room(3);
  const { game, people, type } = match;
  people.forEach(p => type(p, 1, 100));
  player(game, people[0]).hp = 0;
  player(game, people[0]).down = { id: 1, at: 100, seed: 0.1, wordsAt: 0, helpers: new Set() };
  type(people[0], 1, 31000);
  rules.tick(game, 31200, random); // 另外兩個人發呆了
  assert.ok(game.doomAt, '只剩倒下的人在打字，算過半');
});

test('固定測試數字：徽章戰力攻擊最多 30%、血最多 8 格；重複回報、晚回報都不多加；不能拿來回血', () => {
  const { game, people, type } = room(2);
  const report = (attack, hearts, shield = 0) => rules.setBadges(game, { conn: people[0].conn, attack, hearts, shield });
  player(game, people[0]).hp = 2;
  for (let i = 0; i < 5; i += 1) report(2, 1);
  assert.equal(player(game, people[0]).hp, 3, '只補多出來的 1 格');
  report(0, 0);
  report(2, 1);
  assert.equal(player(game, people[0]).hp, 3);
  report(999, 999, 999);
  assert.deepEqual(player(game, people[0]).badges, { attack: 6, hearts: 3, shield: 4 });
  assert.equal(player(game, people[0]).hp, 5);
  assert.equal(rules.maxHp(game, player(game, people[0])), 8);
  type(people[0], 7, 100);
  assert.equal(game.bossMax - game.bossHp, 7 * 1300, '30% 加成用整數算');
  assert.equal(report(-1, 0), false);
  assert.equal(report(1.5, 0), false);
  player(game, people[1]).hp = 0;
  player(game, people[1]).down = { id: 1, at: 0, seed: 0.1, wordsAt: 0, helpers: new Set() };
  rules.setBadges(game, { conn: people[1].conn, attack: 0, hearts: 3, shield: 0 });
  assert.equal(player(game, people[1]).hp, 0, '倒下的人不會因為徽章復活');
});

test('下一場開打時血量直接是加成後的上限', () => {
  const { game, people, start } = room(1, { begin: false });
  rules.setBadges(game, { conn: people[0].conn, attack: 1, hearts: 2, shield: 0 });
  start(0);
  assert.equal(player(game, people[0]).hp, 7);
});

test('護盾：全班一場只用一次，沒有徽章不能開，兩個人同時按只算一次，擋下後沒人扣血', () => {
  const { game, people, type } = room(3);
  people.forEach(p => type(p, 1, 100));
  for (const p of people.slice(0, 2)) rules.setBadges(game, { conn: p.conn, attack: 0, hearts: 0, shield: 1 });
  const answer = cast(game, 1000);
  const area = game.area.id, round = game.round;
  assert.equal(rules.shield(game, { conn: people[2].conn, round, area }, answer), false, '沒有徽章');
  assert.equal(rules.shield(game, { conn: people[0].conn, round, area: area - 1 }, answer), false, '舊的編號');
  assert.equal(rules.shield(game, { conn: people[0].conn, round, area }, answer), true);
  assert.equal(rules.shield(game, { conn: people[1].conn, round, area }, answer), false);
  assert.equal(game.area, null);
  assert.equal(game.lastArea.outcome, 'shielded');
  assert.deepEqual(game.shield, { used: true, by: 1, name: '1 號' });
  assert.deepEqual([...game.players.values()].map(p => p.hp), [5, 5, 5]);
  const again = cast(game, 60000);
  assert.equal(rules.shield(game, { conn: people[1].conn, round, area: game.area.id }, again), false, '第二次不能用');
});

test('血量 25% 以下狂暴：瞄準和範圍技變快、傷害提高', () => {
  const { game, people, type } = room(1);
  type(people[0], 10, 100);
  at(game, 0.25);
  Object.assign(game, { nextAimAt: 1e9, nextAreaAt: 1e9 });
  assert.equal(rules.view(game, people[0].conn, 200).enraged, true);
  const before = game.bossHp;
  type(people[0], 4, 300);
  assert.equal(before - game.bossHp, 4 * 1250);
  Object.assign(game, { nextAimAt: 1000, nextAreaAt: 1e9 });
  rules.tick(game, 1000, random);
  assert.equal(game.nextAimAt, 16000);
  Object.assign(game, { aim: null, nextAreaAt: 2000, nextAimAt: 1e9, quietUntil: 0 });
  rules.tick(game, 2000, random);
  assert.equal(game.nextAreaAt, 24000);
});

test('固定測試數字：魔王血量每升一級多四分之一；五段是 0.6、0.78、1、1.22、1.5 倍', () => {
  for (const [level, scale, hp] of [[1, 'normal', 1], [2, 'normal', 1.25], [3, 'normal', 1.5], [1, 'lowest', 0.6], [1, 'low', 0.78], [1, 'high', 1.22], [1, 'highest', 1.5], [3, 'highest', 2.25]]) {
    const { game, start } = room(2, { begin: false });
    assert.equal(start(0, 0, { level, scale }), true);
    assert.equal(game.bossMax / UNIT, Math.round(2 * FIXED.HP_PER_PLAYER['三年級'] * hp), `${level} ${scale}`);
  }
  const { start } = room(1, { begin: false });
  for (const bad of [{ level: 0 }, { level: 11 }, { level: 1.5 }, { scale: 'huge' }]) assert.equal(start(0, 0, bad), false);
});

test('打贏才升級；用「少很多」「少一點」打贏不升級；魔王贏不升級', () => {
  const win = (scale, level = 1) => {
    const { game, people, type, start } = room(1, { begin: false });
    start(0, 0, { level, scale });
    game.nextAimAt = 1e9;
    type(people[0], 5000, 100);
    assert.equal(game.outcome, 'win');
    return game.result.levelUp;
  };
  assert.equal(win('normal'), 2);
  assert.equal(win('high', 3), 4);
  assert.equal(win('highest'), 2);
  assert.equal(win('low'), 0);
  assert.equal(win('lowest'), 0);
  assert.equal(win('normal', 10), 0);
  const { game } = room(1);
  rules.tick(game, 300000, random);
  assert.equal(game.result.levelUp, 0);
});

test('下一場建議照實際打掉的血推算：五段的分界，剛輸不往上加', () => {
  // 時間到才結束（300 秒），魔王很厚：打掉幾個字母的血，除以「標準」血量的 95%（最後四分之一狂暴）。
  const HP = 5000, standard = HP * 0.95;
  const play = (letters, scale, { badges = 0 } = {}) => {
    const { game, people, type, start } = room(1, { begin: false, options: { HP_PER_PLAYER: { 三年級: HP, all: HP }, BADGE_ATTACK: 0.02 } });
    if (badges) rules.setBadges(game, { conn: people[0].conn, attack: badges, hearts: 0, shield: 0 });
    start(0, 0, { scale });
    game.nextAimAt = game.nextAreaAt = 1e9;
    type(people[0], letters, 60000);
    rules.tick(game, 300000, random);
    return { game, ...game.result };
  };
  const { HP_SCALES, ADVICE_NEED } = rules.RULES;
  const order = ['lowest', 'low', 'normal', 'high', 'highest'];
  assert.deepEqual(Object.keys(HP_SCALES), order);
  assert.deepEqual([play(30, 'normal').speed, play(30, 'normal').withBots], [0.1, false]);
  assert.ok(Math.abs(rules.strength(play(950, 'highest').game) - 950 / standard) < 1e-9);
  order.slice(1).forEach((key, i) => {
    const edge = HP_SCALES[key] * ADVICE_NEED * standard;
    assert.equal(play(Math.ceil(edge) + 1, 'highest').advice.scale, key, `剛好夠 ${key}`);
    assert.equal(play(Math.floor(edge) - 1, 'highest').advice.scale, order[i], `差一點到不了 ${key}`);
  });
  // 前 10 秒打得很快、然後倒下輸掉：推算值很高，但剛輸掉不往上建議。
  const match = room(1, { begin: false, options: { HP_PER_PLAYER: { 三年級: HP, all: HP } } });
  match.start(0, 0, { scale: 'low' });
  match.type(match.people[0], 2000, 100);
  match.game.nextAreaAt = 1e9; // 血掉到一半會放範圍技，這裡不要
  const now = knock(match, match.people[0], 1000);
  for (let t = now; match.game.phase === 'playing' && t < now + 33000; t += 100) rules.tick(match.game, t, random);
  assert.deepEqual([match.game.outcome, match.game.reason], ['lose', 'down']);
  assert.ok(rules.strength(match.game) > HP_SCALES.highest * ADVICE_NEED);
  assert.equal(match.game.result.advice.scale, 'low');
  assert.match(match.game.result.advice.text, /建議選「少一點」.*全班實際打掉的血/);
});

test('徽章多打的血算進建議：打一樣多字母，有攻擊徽章的班建議得比較高', () => {
  const HP = 5000, edge = rules.RULES.HP_SCALES.high * rules.RULES.ADVICE_NEED * HP * 0.95;
  const advised = badges => {
    const { game, people, type, start } = room(1, { begin: false, options: { HP_PER_PLAYER: { 三年級: HP, all: HP }, BADGE_ATTACK: 0.02 } });
    rules.setBadges(game, { conn: people[0].conn, attack: badges, hearts: 0, shield: 0 });
    start(0, 0, { scale: 'highest' });
    game.nextAimAt = game.nextAreaAt = 1e9;
    type(people[0], Math.floor(edge * 0.95), 60000);
    rules.tick(game, 300000, random);
    return game.result.advice.scale;
  };
  assert.equal(advised(0), 'normal');
  assert.equal(advised(6), 'high');
});

test('建議的推算：狂暴加成先除掉，贏了升級要算上多出來的血', () => {
  const rage = room(1, { begin: false });
  rage.start(0);
  rage.game.nextAimAt = rage.game.nextAreaAt = 1e9;
  const max = rage.game.bossMax / UNIT;
  rage.type(rage.people[0], max * 0.8, 1000);
  rage.type(rage.people[0], max * 0.1, 2000);
  assert.equal(rage.game.hits.at(-1).rage, rules.RULES.RAGE_BONUS);
  rules.tick(rage.game, 300000, random);
  assert.ok(Math.abs(rules.strength(rage.game) - 0.9 / 0.95) < 1e-9);
  // 240 秒打倒第 1 級：推算是 1.32 隻標準魔王；第 2 級的血多四分之一，只建議「標準」。
  const up = room(1, { begin: false });
  up.start(0);
  up.game.nextAimAt = up.game.nextAreaAt = 1e9;
  up.type(up.people[0], max, 240000);
  assert.equal(up.game.outcome, 'win');
  assert.equal(up.game.result.levelUp, 2);
  assert.equal(up.game.result.advice.scale, 'normal');
  // 很快就打倒：最高那一段。
  const quick = room(1, { begin: false });
  quick.start(0);
  quick.type(quick.people[0], 5000, 60000);
  assert.equal(quick.game.result.advice.scale, 'highest');
});

test('人很少的時候，建議保守一點（正式數字）', () => {
  const { ADVICE_NEED, ADVICE_NEED_SMALL, ADVICE_SMALL_TEAM, HP_SCALES } = rules.RULES;
  assert.ok(ADVICE_NEED_SMALL > ADVICE_NEED);
  const HP = 5000, between = HP_SCALES.high * (ADVICE_NEED + ADVICE_NEED_SMALL) / 2;
  const advised = count => {
    const { game, people, type, start } = room(count, { begin: false, base: { MAX_LETTERS_PER_SECOND: 1e6, HP_SMALL: [], HP_PER_PLAYER: { 三年級: HP, all: HP } } });
    start(0, 0, { scale: 'highest' });
    game.nextAimAt = game.nextAreaAt = 1e9;
    people.forEach(person => type(person, Math.round(between * HP * 0.95), 60000));
    rules.tick(game, 300000, random);
    return game.result.advice.scale;
  };
  assert.equal(advised(ADVICE_SMALL_TEAM - 1), 'normal');
  assert.equal(advised(ADVICE_SMALL_TEAM), 'high');
});

test('沒打到魔王或提早結束：建議照舊', () => {
  for (const finish of [game => rules.tick(game, 300000, random), game => rules.end(game, { round: game.round }, 100)]) {
    const { game, start } = room(1, { begin: false });
    start(0, 0, { scale: 'high' });
    game.nextAimAt = game.nextAreaAt = 1e9;
    finish(game);
    assert.equal(game.result.advice.scale, 'high');
    assert.match(game.result.advice.text, /照舊用「多一點」/);
  }
});

test('建議看全隊（含假同學），畫面上的速度只算真人並標明有假同學', () => {
  const { game, people, type, start } = room(1, { begin: false, options: { HP_PER_PLAYER: { 三年級: 5000, all: 5000 } } });
  start(0, 1);
  game.nextAimAt = game.nextAreaAt = 1e9;
  type(people[0], 150, 60000);
  game.players.get('bot01').correct = 30;
  rules.tick(game, 300000, random);
  assert.equal(game.result.speed, 0.5);
  assert.equal(game.result.withBots, true);
  assert.match(game.result.advice.text, /全隊（含假同學）實際打掉的血/);
});

test('獎項：救援王、進步最多、最長連擊用座號；假同學不領獎；真人不到 3 個不頒', () => {
  const { game, people, type, finish, start } = room(3, { begin: false });
  start(0, 2);
  people.forEach(p => { p.words = 0; });
  const [a, b, c] = people;
  type(a, 20, 1000, 20); // 前半場一半打錯
  type(b, 30, 1000);
  c.streak = 25;
  type(c, 30, 1000);
  game.aim = { id: ++game.eventId, seat: a.seat, durationMs: 8000, deadline: 1e9, helpers: new Set(), seed: 0.5 };
  finish(b, 2000);
  game.aim = null;
  type(a, 30, 200000);
  Object.assign(game.players.get('bot01'), { rescues: 99, streak: 999 }); // 假同學
  rules.tick(game, 300000, random);
  const award = kind => game.result.awards.find(item => item.kind === kind);
  assert.deepEqual(award('rescue').seats, [2]);
  assert.deepEqual(award('improve').seats, [1]);
  assert.deepEqual(award('streak').seats, [3]);
  const two = room(2);
  two.type(two.people[0], 30, 100);
  two.people[0].streak = 30;
  two.type(two.people[1], 30, 100);
  rules.tick(two.game, 300000, random);
  assert.deepEqual(two.game.result.awards, []);
});

test('老師提早結束：連按兩次只算一次，不算輸贏，也不升級', () => {
  const { game } = room(1);
  const { round } = game;
  assert.equal(rules.end(game, { round: round - 1 }, 100), false);
  assert.equal(rules.end(game, { round }, 100), true);
  assert.equal(rules.end(game, { round }, 100), false);
  assert.equal(game.outcome, 'stopped');
  assert.equal(game.result.levelUp, 0);
});

test('沒有真人在線時老師不能開始', () => {
  const game = rules.createGame(WORDS, FIXED);
  assert.equal(rules.start(game, { round: 1, bots: 9, speed: 'normal' }, 0), false);
});

test('服務重開後場次編號不同：舊畫面的累計數不會算進新場次', () => {
  const game = rules.createGame(WORDS, FIXED, { firstRound: 987654321 });
  rules.join(game, { seat: '30101', token: 'token0000', grade: '三年級', conn: 'new' }, 0);
  rules.setOnline(game, 'new', true, 0);
  rules.start(game, { round: 987654321, bots: 0, speed: 'normal' }, 0);
  const old = { conn: 'new', round: 1, seq: 500, correct: 100, wrong: 0, recent: '1', words: 20, missed: 0, streak: 9, done: [] };
  assert.equal(rules.report(game, old, 100, random).ok, true);
  assert.equal(game.bossHp, game.bossMax);
});

test('老師畫面和其他同學看到的內容沒有任何人的打錯次數', () => {
  const { game, people, type } = room(3);
  type(people[0], 3, 1000, 17);
  const teacher = JSON.stringify(rules.teacherView(game, 2000));
  assert.ok(!/"(wrong|recent|correct)"/.test(teacher), teacher);
  rules.end(game, { round: game.round }, 3000);
  assert.ok(!/"(wrong|recent|correct)"/.test(JSON.stringify(rules.teacherView(game, 3000))));
});

test('實際使用的數字：狂暴時瞄準和範圍技都比平常密，每個年級都有份量', () => {
  const { RULES } = rules;
  assert.ok(RULES.RAGE_AIM_EVERY_SECONDS < RULES.AIM_EVERY_SECONDS);
  assert.ok(RULES.RAGE_AREA_EVERY_SECONDS < RULES.AREA_EVERY_SECONDS);
  for (const grade of [...rules.GRADES]) assert.ok(RULES.HP_PER_PLAYER[grade] > 0, grade);
});

test('倒數開始後，倒下的人因為太久沒按鍵，不會被當成發呆而取消倒數；開始前就發呆的人仍不算', () => {
  const fall = (game, person) => Object.assign(player(game, person), { hp: 0, down: { id: ++game.eventId, at: 0, seed: 0.1, wordsAt: 0, helpers: new Set() } });
  for (const count of [2, 1]) {
    const { game, people, type } = room(count);
    people.forEach(p => type(p, 1, 100));
    people.forEach(p => fall(game, p)); // 18 秒多沒按鍵才倒下（例如整個範圍技都沒理）
    rules.tick(game, 19000, random);
    assert.ok(game.doomAt, `${count} 人`);
    for (let now = 19100; now <= 52000 && game.phase === 'playing'; now += 100) rules.tick(game, now, random);
    assert.equal(game.phase, 'over', `${count} 人：倒數完要分出勝負`);
    assert.equal(game.reason, 'down');
  }
  const afk = room(3);
  afk.people.forEach(p => afk.type(p, 1, 100));
  afk.type(afk.people[0], 1, 31000);
  afk.type(afk.people[1], 1, 31000);
  fall(afk.game, afk.people[2]); // 早就發呆的人倒下，不算
  fall(afk.game, afk.people[0]);
  rules.tick(afk.game, 31200, random);
  assert.equal(Boolean(afk.game.doomAt), false, '在打字的 2 人只倒 1 個');
});

test('傷害明細：看得出基本值和三個倍率，加總等於魔王扣掉的血；不會送到任何畫面', () => {
  const { game, people, type } = room(2);
  rules.setBadges(game, { conn: people[0].conn, attack: 6, hearts: 0, shield: 0 });
  type(people[0], 10, 100);
  game.stunUntil = 5000;
  type(people[1], 4, 200);
  assert.deepEqual(game.hits.map(({ seat, letters, attack, stun, rage, damage }) => [seat, letters, attack, stun, rage, damage]), [
    [people[0].seat, 10, 1.3, 1, 1, 13], [people[1].seat, 4, 1, 2, 1, 8],
  ]);
  game.bossHp = 3 * UNIT; // 快打倒了：最後一下只記實際扣掉的
  type(people[1], 10, 6000);
  assert.deepEqual([game.hits.at(-1).rage, game.hits.at(-1).damage], [1.25, 3]);
  for (const seen of [rules.view(game, people[0].conn, 6000), rules.teacherView(game, 6000)]) assert.doesNotMatch(JSON.stringify(seen), /"(hits|letters|damage|rage|stun)":/);
});

test('可調數字可以從外面蓋掉（含扣幾格愛心），不改到預設值', () => {
  const before = JSON.stringify(rules.RULES);
  const { game } = room(1, { options: { AIM_DAMAGE: 3, STUN_BONUS: 4, HP_PER_PLAYER: { 三年級: 50, 四年級: 50, 五年級: 50, 六年級: 50, all: 50 } } });
  assert.equal(game.bossMax / UNIT, 50);
  assert.equal(game.rules.AIM_DAMAGE, 3);
  assert.equal(game.rules.STUN_BONUS, 4);
  assert.equal(JSON.stringify(rules.RULES), before);
});

// ---------- 學生電腦送來的數字合不合理 ----------
const REAL_LIMIT = { MAX_LETTERS_PER_SECOND: rules.RULES.MAX_LETTERS_PER_SECOND };

test('打字速度上限：每秒 10 個字母打滿一分鐘、斷線 15 秒後一次補送，都全部算', () => {
  const { game, people: [p], type } = room(1, { options: { ...REAL_LIMIT, HP_PER_PLAYER: { 三年級: 5000, all: 5000 } } });
  let now = 0;
  for (let i = 0; i < 120; i += 1) type(p, 5, now += 500);
  assert.equal(hpLost(game), 600);
  type(p, 150, now += 15000);
  assert.equal(hpLost(game), 750);
  // 兩份進度擠在一起到，也不誤擋。
  type(p, 10, now += 1000);
  type(p, 10, now);
  assert.equal(hpLost(game), 770);
});

test('一次暴增不算：重送、之後的進度都不會把那一段補算回來，後面正常打的照算', () => {
  const { game, people: [p], type, message } = room(1, { options: { ...REAL_LIMIT, HP_PER_PLAYER: { 三年級: 5000, all: 5000 } } });
  type(p, 5, 1000);
  type(p, 3000, 1500);
  assert.equal(hpLost(game), 5);
  for (let i = 0; i < 10; i += 1) rules.report(game, message(p), 1500 + i * 5000, random); // 重送
  assert.equal(hpLost(game), 5);
  type(p, 4, 60000);
  assert.equal(hpLost(game), 9);
  // 重新整理後照服務說的累計數接著打，也不會補算。
  const me = rules.view(game, p.conn, 60000).me;
  Object.assign(p, { seq: me.seq, correct: me.correct });
  type(p, 2, 61000);
  assert.equal(hpLost(game), 11);
  assert.equal(game.players.get(p.seat).correct, 11);
});

test('小份小份一直送，也快不過每秒上限；停很久再一次送也一樣', () => {
  const { game, people: [p], type } = room(1, { options: { ...REAL_LIMIT, HP_PER_PLAYER: { 三年級: 90000, all: 90000 } } });
  for (let now = 10; now <= 10000; now += 10) type(p, 1, now); // 每秒 100 個
  assert.ok(hpLost(game) <= 10 * rules.RULES.MAX_LETTERS_PER_SECOND + rules.RULES.LETTERS_SPARE, String(hpLost(game)));
  const before = hpLost(game);
  type(p, 1000, 200000);
  assert.equal(hpLost(game), before);
});

test('全班正確率是全班加在一起算；真人不到 3 個就不寫，學生畫面拿不到', () => {
  const three = room(3);
  three.type(three.people[0], 30, 1000, 0);
  three.type(three.people[1], 10, 1000, 10);
  three.type(three.people[2], 20, 1000, 5);
  rules.end(three.game, { round: three.game.round }, 60000);
  assert.equal(rules.teacherView(three.game, 60000).result.accuracy, 80);
  assert.ok(!('accuracy' in rules.view(three.game, 'conn-1', 60000).result));
  const two = room(2);
  two.type(two.people[0], 30, 1000, 0);
  two.type(two.people[1], 10, 1000, 10);
  rules.end(two.game, { round: two.game.round }, 60000);
  assert.equal(two.game.result.accuracy, null);
});

test('上一班離開的人不佔位子；對戰中斷線的人位子留著', () => {
  const { game, people, start } = room(40, { begin: false });
  const next = now => rules.join(game, { seat: '30201', token: 'tokennew', grade: '三年級', conn: 'new' }, now);
  assert.equal(next(1000).reason, 'full');
  for (const p of people.slice(1)) rules.setOnline(game, p.conn, false, 2000);
  assert.equal(next(5000).reason, 'full', '剛斷線的人可能會回來');
  assert.equal(next(20000).ok, true);
  assert.equal(game.players.size, 2);
  assert.equal(start(21000), true);
  rules.setOnline(game, 'conn-1', false, 22000);
  rules.join(game, { seat: '30202', token: 'tokennew', grade: '三年級', conn: 'new2' }, 90000);
  assert.ok(game.players.has('30101'));
});

test('防禦單字一出現就說打完了：先不算；過了打得完的時間再送到才算', () => {
  const { game, people: [p], type, message } = room(1, { options: { ...REAL_LIMIT, AREA_FROM: 0 } });
  for (let now = 1000; now <= 19000; now += 1000) type(p, 2, now);
  rules.tick(game, 20000, random);
  const { aim } = game;
  assert.ok(aim);
  p.done = [{ id: aim.id, took: 1 }];
  type(p, 0, 20050);
  assert.equal(game.aim, aim);
  type(p, 0, 20500);
  assert.equal(game.last.outcome, 'self');
  assert.equal(message(p).done.length, 1);
});

test('範圍技作答到一半才復活的人，沒有完整的時間，不扣他的血、也不算進八成', () => {
  const match = room(3);
  const { game, people, type } = match;
  people.forEach(person => type(person, 10, 100));
  const down = knock(match, people[0], 1000);
  const answerAt = cast(game, down + 1000);
  people[0].words += 3;
  type(people[0], 9, answerAt + 6000);
  assert.equal(player(game, people[0]).hp, 2, '應該先復活');
  const others = people.slice(1).map(person => player(game, person).hp);
  rules.tick(game, game.area.deadline + 1, random);
  assert.equal(player(game, people[0]).hp, 2, '剛復活不能馬上又扣血');
  people.slice(1).forEach((person, i) => assert.ok(player(game, person).hp < others[i], '其他沒打完的人照樣扣'));
});

// ---------- 老師選的徽章方向和緊張程度（用 rules.mjs 的正式數字） ----------
const liveRoom = (count, extra = {}) => room(count, { base: { MAX_LETTERS_PER_SECOND: 1e6, ...extra }, begin: false });
const badged = (match, badges) => rules.setBadges(match.game, { conn: match.people[0].conn, attack: 0, hearts: 0, shield: 0, ...badges });

test('三種方向 × 兩種緊張程度：秒數、徽章、血量各自生效', () => {
  const { STYLES, TENSIONS, RULES } = rules;
  assert.deepEqual(Object.keys(STYLES), ['even', 'attack', 'tank']);
  assert.deepEqual(Object.keys(TENSIONS), ['relaxed', 'tense']);
  for (const style of Object.keys(STYLES)) for (const tension of Object.keys(TENSIONS)) {
    const match = liveRoom(2), { game, people, type, start } = match, numbers = STYLES[style].rules, label = `${style} ${tension}`;
    badged(match, { attack: 6, hearts: 3, shield: 4 });
    start(0, 0, { style, tension });
    assert.deepEqual([game.style, game.tension], [style, tension]);
    assert.equal(rules.defendDuration(game, '三年級'), TENSIONS[tension].defend * 1000, label);
    assert.equal(rules.areaDuration(game, 'fire', '六年級'), TENSIONS[tension].area * 1000, label);
    assert.equal(game.bossMax / UNIT, Math.round(2 * TENSIONS[tension].portion * (RULES.HP_SMALL[1] ?? 1)), label);
    assert.equal(player(game, people[0]).hp, RULES.PLAYER_HP + 3 * numbers.BADGE_HEARTS_PER, label);
    type(people[0], 10, 100);
    assert.ok(Math.abs(game.hits.at(-1).attack - (1 + 6 * numbers.BADGE_ATTACK + 3 * numbers.BADGE_HEART_ATTACK)) < 1e-9, label);
    const seen = rules.view(game, people[0].conn, 100);
    assert.equal(seen.setting.styleName, STYLES[style].name);
    assert.equal(seen.setting.tensionName, TENSIONS[tension].name);
    assert.equal(seen.setting.heartHp, numbers.BADGE_HEARTS_PER);
    assert.equal(seen.setting.shieldStuns, numbers.SHIELD_STUN_SECONDS > 0);
    assert.equal(seen.me.defendSeconds, TENSIONS[tension].defend);
    assert.equal(seen.me.areaSeconds, TENSIONS[tension].area);
    assert.equal(seen.me.maxHp, player(game, people[0]).hp);
  }
});

test('不在清單裡的方向或緊張程度開不了場，什麼都沒改', () => {
  const { game, start } = liveRoom(1);
  for (const bad of [{ style: 'x' }, { tension: 'x' }, { style: 'toString' }, { tension: '__proto__' }, { style: '' }]) {
    assert.equal(start(0, 0, bad), false, JSON.stringify(bad));
    assert.equal(rules.preset(game, { style: 'even', tension: 'relaxed', ...bad }), false);
  }
  assert.deepEqual([game.phase, game.style, game.tension, game.players.size], ['lobby', 'even', 'relaxed', 1]);
});

test('重送開始不改已開的那一場；開打後換不了；下一場才能換', () => {
  const { game, people, start } = liveRoom(1);
  const round = game.round;
  assert.equal(start(0, 0, { style: 'attack', tension: 'tense' }), true);
  const { rules: used, bossMax } = game;
  assert.equal(start(10, 0, { style: 'tank', tension: 'relaxed' }), false);
  assert.equal(rules.preset(game, { style: 'tank', tension: 'relaxed' }), false);
  assert.deepEqual([game.style, game.tension, game.rules, game.bossMax], ['attack', 'tense', used, bossMax]);
  rules.end(game, { round }, 100);
  assert.equal(rules.preset(game, { style: 'tank', tension: 'relaxed' }), false, '結束畫面也不換');
  rules.again(game, { round }, 200);
  assert.equal(rules.preset(game, { style: 'tank', tension: 'relaxed' }), true);
  assert.equal(rules.view(game, people[0].conn, 200).setting.style, 'tank');
});

test('測試或試玩另外給的數字，永遠蓋在老師選的設定上面', () => {
  const { game, start } = liveRoom(1, { BADGE_ATTACK: 0.5 });
  start(0, 0, { style: 'tank', tension: 'tense' });
  assert.equal(game.rules.BADGE_ATTACK, 0.5);
  assert.equal(game.rules.BADGE_HEARTS_PER, rules.STYLES.tank.rules.BADGE_HEARTS_PER);
});

test('人很少時血量打折，15 人起不打折', () => {
  const { RULES, TENSIONS } = rules;
  for (const count of [1, 2, 14, 15, 30]) {
    const { game, start } = liveRoom(count);
    start(0);
    assert.equal(game.bossMax / UNIT, Math.round(count * TENSIONS.relaxed.portion * (RULES.HP_SMALL[count - 1] ?? 1)), `${count} 人`);
  }
  assert.ok(RULES.HP_SMALL.length < 15 && RULES.HP_SMALL.every(share => share > 0 && share < 1));
});

test('護盾後魔王暈多久看全班平均護盾徽章；之後擋下瞄準的短暈眩不會把它蓋短', () => {
  const match = liveRoom(4), { game, people, type, finish, start } = match;
  badged(match, { shield: 4 });
  start(0);
  people.forEach(p => type(p, 20, 100));
  const answer = cast(game, 1000);
  assert.equal(rules.shield(game, { conn: people[0].conn, round: game.round, area: game.area.id }, answer), true);
  const until = answer + rules.STYLES.even.rules.SHIELD_STUN_SECONDS * 1000; // 4 個徽章 ÷ 4 人 = 平均 1 個
  assert.equal(game.stunUntil, until);
  Object.assign(game, { quietUntil: 0, nextAreaAt: answer + 100000, nextAimAt: answer + 100 });
  rules.tick(game, answer + 100, random);
  finish(people.find(p => player(game, p).seat === game.aim.seat), answer + 1100);
  assert.equal(game.last.outcome, 'self');
  assert.equal(game.stunUntil, until);
});

// ====================== 第一次檢查後的修正 ======================

// 直接讓某個人倒下。
const fallen = (game, person, at = 100) => Object.assign(player(game, person), { hp: 0, down: { id: ++game.eventId, at, seed: 0.1, wordsAt: player(game, person).words, helpers: new Set() } });

test('只有 1 個人在場時，打對 1 個換上來的短字就復活；2 個人時照舊要 3 個字', () => {
  assert.equal(rules.RULES.DOOM_SECONDS, 30);
  assert.equal(rules.RULES.SOLO_REVIVE_WORDS, 1);
  const solo = room(1);
  const [me] = solo.people;
  solo.type(me, 10, 100);
  fallen(solo.game, me);
  const down = rules.view(solo.game, me.conn, 200).me.down;
  assert.equal(down.reviveLeft, 1);
  assert.ok(down.word.word.length >= 2 && down.word.word.length <= 4, down.word.word);
  me.words += 1;
  solo.type(me, 3, 5000);
  assert.equal(player(solo.game, me).down, null);
  assert.equal(solo.game.lastRevive.how, 'self');
  const two = room(2);
  const [a] = two.people;
  two.people.forEach(p => two.type(p, 10, 100));
  fallen(two.game, a);
  const other = rules.view(two.game, a.conn, 200).me.down;
  assert.deepEqual([other.reviveLeft, other.word], [3, null]);
  a.words += 1;
  two.type(a, 3, 5000);
  assert.ok(player(two.game, a).down, '1 個字還不夠');
  a.words += 2;
  two.type(a, 6, 8000);
  assert.equal(player(two.game, a).down, null);
});

test('在場的人全部倒下時也是打 1 個短字就站起來；有人站起來以後，另一個照舊要 3 個字（扶也可以）', () => {
  const { game, people, type } = room(2);
  const [a, b] = people;
  people.forEach(p => type(p, 10, 100));
  fallen(game, a);
  fallen(game, b);
  rules.tick(game, 200, random);
  assert.ok(game.doomAt, '兩個都倒下，開始倒數');
  for (const one of people) {
    const down = rules.view(game, one.conn, 300).me.down;
    assert.equal(down.reviveLeft, 1);
    assert.ok(down.word);
  }
  a.words += 1;
  type(a, 3, 5000);
  assert.equal(player(game, a).down, null);
  rules.tick(game, 5100, random);
  assert.equal(game.doomAt, 0);
  const left = rules.view(game, b.conn, 5200).me.down;
  assert.deepEqual([left.reviveLeft, left.word], [3, null]);
});

test('在場只有 1、2 個人時結果記 few，畫面不寫「過半的人」', () => {
  for (const [count, few] of [[1, true], [2, true], [3, false]]) {
    const { game, people, type } = room(count);
    people.forEach(p => type(p, 1, 100));
    rules.tick(game, 300000, random);
    assert.equal(game.result.few, few, `${count} 人`);
    assert.equal(rules.view(game, people[0].conn, 300100).result.few, few);
  }
});

// count 個人進場，第 1 個被瞄準、第 2 個倒下。
function crowd(count) {
  const match = room(count);
  const { game, people, type } = match;
  people.forEach(p => type(p, 10, 100));
  fallen(game, people[1]);
  Object.assign(game, { forced: people[0].seat, nextAimAt: 200, quietUntil: 0, nextAreaAt: 1e9 });
  rules.tick(game, 200, random);
  assert.equal(game.aim.seat, people[0].seat);
  return match;
}
const duty = (match, i, now = 300) => rules.view(match.game, match.people[i].conn, now).me.duty;

test('有人被瞄準又有人倒下、站著的人夠多：分兩組，同一次瞄準不改組，做完一種換另一種', () => {
  const match = crowd(8);
  const { game, people, finish } = match;
  const others = [2, 3, 4, 5, 6, 7];
  const first = others.map(i => duty(match, i));
  assert.equal(first.filter(value => value === 'aim').length, 3);
  assert.equal(first.filter(value => value === 'ghost').length, 3);
  assert.equal(duty(match, 0), null, '被瞄準的人打自己的字');
  assert.equal(duty(match, 1), null, '倒下的人打自己的字');
  rules.setOnline(game, people[7].conn, false, 400); // 有人斷線也不重新分組
  for (let now = 500; now < 3000; now += 100) rules.tick(game, now, random);
  assert.deepEqual(others.slice(0, 5).map(i => duty(match, i, 3000)), first.slice(0, 5));
  const helper = others[first.indexOf('ghost')];
  finish(people[helper], 4000, 3000, game.players.get(people[1].seat).down.id);
  assert.equal(duty(match, helper, 4100), 'aim', '扶過倒下的人，換看被瞄準的人');
});

test('分組後照畫面做，兩邊都救得到；只有 4 個人站著、人手不夠也不會卡住', () => {
  for (const count of [5, 6, 30]) {
    const match = crowd(count);
    const { game, people, finish } = match;
    const ghost = game.players.get(people[1].seat);
    const ghostId = ghost.down.id, aimId = game.aim.id;
    let now = 3000;
    for (let turn = 0; turn < 3 && (ghost.down || game.aim); turn += 1) {
      for (const [i, person] of people.entries()) {
        const what = duty(match, i, now);
        if (what === 'aim' && game.aim) finish(person, now += 20, 2000, aimId);
        else if (what === 'ghost' && ghost.down) finish(person, now += 20, 2000, ghostId);
      }
    }
    assert.equal(game.aim, null, `${count} 人：瞄準擋下`);
    assert.equal(game.last.outcome, 'rescued', `${count} 人`);
    assert.equal(ghost.down, null, `${count} 人：倒下的人站起來`);
  }
});

test('站著的人不到 4 個：先救被瞄準的人，幫過就改看倒下的人', () => {
  const match = crowd(4); // 站著 3 個：被瞄準 1 個、可以幫忙 2 個
  const { game, people, finish } = match;
  assert.deepEqual([duty(match, 2), duty(match, 3)], ['aim', 'aim']);
  finish(people[2], 3000);
  assert.deepEqual([duty(match, 2, 3100), duty(match, 3, 3100)], ['ghost', 'aim']);
  assert.equal(game.aim.squads, null);
});

test('剛復活的人 15 秒內不被瞄準', () => {
  const { game, people, type } = room(3, { base: rules.RULES });
  people.forEach(p => type(p, 10, 100));
  fallen(game, people[0]);
  people[0].words = 3;
  type(people[0], 9, 5000);
  assert.equal(player(game, people[0]).down, null);
  const aimAt = now => {
    Object.assign(game, { aim: null, area: null, forced: null, nextAimAt: now, quietUntil: 0, nextAreaAt: 1e9 });
    for (const p of people) Object.assign(player(game, p), { recent: p === people[0] ? '0000000000' : '1111111111', restUntil: 0 });
    rules.tick(game, now, random);
    return game.aim?.seat;
  };
  assert.notEqual(aimAt(19000), people[0].seat, '復活後 14 秒');
  assert.equal(aimAt(20100), people[0].seat, '15 秒後照常');
});

test('開打後才進來的人：看規則的幾秒內不被瞄準，範圍技也不扣他', () => {
  const { game, people, type } = room(1, { base: rules.RULES });
  type(people[0], 10, 100);
  assert.equal(rules.join(game, { seat: '30130', token: 'latelate', grade: '三年級', conn: 'late' }, 30000).ok, true);
  rules.setOnline(game, 'late', true, 30000);
  const late = game.players.get('30130');
  Object.assign(late, { recent: '0000000000' });
  const aimAt = now => {
    Object.assign(game, { aim: null, area: null, nextAimAt: now, quietUntil: 0, nextAreaAt: 1e9 });
    late.restUntil = 0;
    player(game, people[0]).restUntil = 0;
    rules.tick(game, now, random);
    return game.aim?.seat;
  };
  assert.equal(aimAt(35000), people[0].seat, '5 秒時還在看規則');
  assert.equal(aimAt(36500), '30130', '看完就和大家一樣');
  Object.assign(game, { aim: null, quietUntil: 0, nextAimAt: 1e9 });
  rules.join(game, { seat: '30131', token: 'latelat2', grade: '三年級', conn: 'late2' }, 40000);
  rules.setOnline(game, 'late2', true, 40000);
  const other = game.players.get('30131');
  cast(game, 40200); // 作答在他看完規則前就開始
  for (let now = game.area.answerAt; game.area; now += 1000) rules.tick(game, now, random);
  assert.equal(other.hp, rules.maxHp(game, other), '看規則時開始的範圍技不扣他');
});

test('對戰中重新整理不算中途加入：不給規則卡，也不能靠它躲攻擊', () => {
  const { game, people, type } = room(1, { base: rules.RULES });
  type(people[0], 10, 100);
  const before = player(game, people[0]).safeUntil;
  assert.equal(rules.join(game, { seat: people[0].seat, token: 'token0000', grade: '三年級', conn: 'again' }, 30000).ok, true);
  assert.equal(player(game, people[0]).safeUntil, before);
  rules.setOnline(game, 'again', true, 30000);
  assert.equal(rules.view(game, 'again', 30100).me.intro, false);
  rules.join(game, { seat: '30130', token: 'latelate', grade: '三年級', conn: 'late' }, 30000);
  assert.equal(rules.view(game, 'late', 30100).me.intro, true);
  assert.equal(rules.view(game, 'late', 37000).me.intro, false);
});

test('按護盾時剛好沒有人在線，魔王的暈眩時間仍是數字，之後還暈得了', () => {
  const { game, people, type } = room(1, { options: { SHIELD_STUN_SECONDS: 5 } });
  type(people[0], 1, 100);
  rules.setBadges(game, { conn: people[0].conn, attack: 0, hearts: 0, shield: 2 });
  const answer = cast(game, 1000);
  rules.setOnline(game, people[0].conn, false, answer); // 短暫斷線，連線編號還在
  assert.equal(rules.shield(game, { conn: people[0].conn, round: game.round, area: game.area.id }, answer), true);
  assert.equal(game.stunUntil, answer + 2 * 5000);
  assert.ok(Number.isFinite(game.stunUntil));
});

test('徽章方向的說明和圖鑑用同一套叫法', () => {
  assert.match(rules.STYLES.attack.note, /「打完不同字」的徽章/);
  assert.match(rules.STYLES.tank.note, /「連續沒打錯」的徽章.*顆愛心/);
});

test('分組進行中才站起來或連回來的人，當下就分好組，下一拍不會跳來跳去', () => {
  const match = crowd(9);
  const { game, people, type } = match;
  // 再倒下一個（還沒進過分組名單），然後讓他自己站起來。
  const rising = people[8];
  game.aim.squads.delete(rising.seat);
  fallen(game, rising);
  rules.setOnline(game, people[7].conn, false, 300); // 讓另一組少一個，補人時會分到「扶倒下的人」
  game.aim.squads.delete(people[7].seat);
  rising.words = 3;
  type(rising, 9, 5000);
  assert.equal(player(game, rising).down, null);
  const risen = duty(match, 8, 5000), stamp = game.stamp;
  rules.setOnline(game, people[7].conn, true, 5050);
  assert.ok(game.stamp > stamp, '分好就推播');
  const back = duty(match, 7, 5050);
  assert.ok(game.aim.squads.has(rising.seat) && game.aim.squads.has(people[7].seat));
  rules.tick(game, 5100, random);
  assert.deepEqual([duty(match, 8, 5100), duty(match, 7, 5100)], [risen, back]);
});

test('剛站起來的人重新整理，不能連之後的範圍技也躲掉', () => {
  const { game, people, type } = room(2, { base: rules.RULES });
  people.forEach(p => type(p, 10, 100));
  fallen(game, people[0]);
  people[0].words = 3;
  type(people[0], 9, 5000);
  const me = player(game, people[0]);
  assert.equal(me.down, null);
  rules.join(game, { seat: people[0].seat, token: 'token0000', grade: '三年級', conn: 'again' }, 6000);
  rules.setOnline(game, 'again', true, 6000);
  assert.equal(me.readySince, 6000);
  assert.ok(me.safeUntil > 6000, '不被瞄準的保護還在');
});

test('換班：等待時新的班進來，上一班斷線的座號收掉；同一班斷線的、剛斷線的、有人混班時都留著', () => {
  const game = rules.createGame([{ grade: '三年級', word: 'cat', target: 'cat', pic: true }], {}, { firstRound: 1 });
  const enter = (seat, now) => {
    assert.equal(rules.join(game, { seat, token: `token${seat}`, grade: '三年級', conn: `c${seat}` }, now).ok, true);
    rules.setOnline(game, `c${seat}`, true, now);
  };
  const seats = () => [...game.players.keys()].sort().join(',');
  enter('30101', 0); enter('30102', 0);
  rules.setOnline(game, 'c30102', false, 1000);
  enter('30103', 60000);
  assert.equal(seats(), '30101,30102,30103', '同一班斷線的留著');
  enter('60199', 60000);
  assert.equal(seats(), '30101,30102,30103,60199', '有人混班不收');
  rules.setOnline(game, 'c60199', false, 61000);
  rules.setOnline(game, 'c30101', false, 61000);
  rules.setOnline(game, 'c30103', false, 65000);
  enter('60101', 72000);
  assert.equal(seats(), '30103,60101,60199', '離開滿 10 秒的別班才收，自己班的留著');
  enter('60102', 76000);
  assert.equal(seats(), '60101,60102,60199');
});

test('老師看得到每個人打完、打錯幾個字；重送不多算，其他學生看不到，下一場歸零', () => {
  const { game, people, type } = room(2);
  Object.assign(people[0], { words: 3, missed: 2 });
  type(people[0], 12, 5000, 3);
  Object.assign(people[0], { words: 1, missed: 1 }); // 比較小的數字不會蓋掉
  type(people[0], 0, 5500);
  Object.assign(people[1], { words: 1, missed: 9 }); // 打錯的字不會比按錯的鍵多
  type(people[1], 4, 5500, 1);
  const seen = rules.teacherView(game, 6000).players.map(({ number, words, missed }) => [number, words, missed]);
  assert.deepEqual(seen, [[1, 3, 2], [2, 1, 1]]);
  assert.equal(rules.view(game, people[0].conn, 6000).me.missed, 2, '重新整理後接著算');
  const other = JSON.stringify({ ...rules.view(game, people[1].conn, 6000), me: null });
  assert.doesNotMatch(other, /"(missed|words|wrong)"/);
  rules.end(game, { round: game.round }, 7000);
  assert.equal(rules.teacherView(game, 7000).players[0].missed, 2, '結束畫面還看得到');
  rules.again(game, { round: game.round }, 8000);
  assert.deepEqual(rules.teacherView(game, 8000).players.map(({ words, missed }) => [words, missed]), [[0, 0], [0, 0]]);
});

test('團戰畫面：黑影照進場順序，看得出誰在打、誰倒下、誰不在、瞄準誰，不含打字數字', () => {
  const { game, people, type } = room(4, { base: rules.RULES });
  type(people[0], 5, 3000);
  fallen(game, people[2]);
  rules.setOnline(game, people[3].conn, false, 3000);
  const seen = now => rules.view(game, people[1].conn, now);
  assert.equal(seen(3100).raid.party, '!.x-');
  assert.equal(seen(3100).me.slot, 1);
  assert.deepEqual(seen(3100).raid.marks, [[2, '3 號']]);
  assert.equal(seen(3000 + rules.RULES.HIT_SHOW_MS).raid.party[0], '.', '停一下就不算正在打');
  assert.deepEqual(rules.teacherView(game, 3100).raid, seen(3100).raid, '老師和學生看到一樣的團戰');
  type(people[1], 8, 21000, 4);
  rules.tick(game, 21100, random);
  assert.equal(seen(21100).raid.aim, 1);
  assert.equal(seen(21100).raid.aimId, game.aim.id);
  assert.deepEqual(Object.keys(seen(21100).raid).sort(), ['aim', 'aimId', 'last', 'marks', 'party']);
  rules.end(game, { round: game.round }, 22000);
  assert.equal(seen(22000).raid, null, '沒在對戰就不送');
});
