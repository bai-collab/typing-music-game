import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../rules.mjs';

const WORDS = ['三年級', '四年級', '五年級', '六年級'].flatMap(grade =>
  ['cat', 'dog', 'sun', 'a/an', 'yo-yo', 'elephant', 'post office'].map(word => ({ grade, word, target: word })));
const random = () => 0.5;

// 一場對戰的小幫手：seats 裡每個人都進場並連上。
function room(count = 1, { grade = '三年級', options = {}, begin = true } = {}) {
  const game = rules.createGame(WORDS, options);
  const people = Array.from({ length: count }, (_, i) => {
    const seat = `301${String(i + 1).padStart(2, '0')}`;
    const person = { seat, conn: `conn-${i + 1}`, seq: 0, correct: 0, wrong: 0, recent: '', done: 0, took: 0 };
    assert.equal(rules.join(game, { seat, token: `token000${i}`, grade, conn: person.conn }, 0).ok, true);
    rules.setOnline(game, person.conn, true, 0);
    return person;
  });
  const message = p => ({ conn: p.conn, round: game.round, seq: p.seq, correct: p.correct, wrong: p.wrong, recent: p.recent, done: p.done, took: p.took });
  // 打 right 個對的、miss 個錯的，送出一次進度。
  const type = (p, right, now, miss = 0) => {
    p.correct += right;
    p.wrong += miss;
    p.recent = (p.recent + '1'.repeat(right) + '0'.repeat(miss)).slice(-30);
    p.seq += 1;
    return rules.report(game, message(p), now, random);
  };
  const finish = (p, now, took = 3000) => {
    Object.assign(p, { done: game.aim.id, took });
    return type(p, 3, now);
  };
  const start = (now = 0, bots = 0) => rules.start(game, { conn: people[0].conn, round: game.round, bots, speed: 'normal' }, now);
  if (begin) assert.equal(start(), true);
  return { game, people, type, finish, start, message };
}
const hpLost = game => game.bossMax - game.bossHp;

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
  for (const helper of people.slice(1, 4)) {
    Object.assign(helper, { done: id, took: 3000 });
    type(helper, 3, 23000);
  }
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
    const id = match.game.aim.id;
    Object.assign(match.people[0], { done: id, took });
    match.type(match.people[0], 3, 20000 + arrive);
    rules.tick(match.game, 40000, random);
    return match.game;
  };
  assert.equal(play(8000, 800 + 8000 + 800).last.outcome, 'self'); // 三年級 8 秒
  const late = play(8000, 10100);                                  // 超過 8 秒加 2 秒緩衝才送到
  assert.equal(late.last.outcome, 'missed');
  assert.equal(late.players.get('30101').hp, 4);
  assert.equal(play(9000, 9000).last.outcome, 'missed');           // 沒有延遲，但慢 1 秒打完
});

test('五、六年級作答 6 秒，魔王血量按年級', () => {
  for (const [grade, seconds, hp] of [['三年級', 8, 120], ['四年級', 8, 160], ['五年級', 6, 210], ['六年級', 6, 270], ['all', 8, 120]]) {
    const { game, people, type } = room(1, { grade });
    assert.equal(game.bossMax, hp);
    type(people[0], 10, 1000);
    rules.tick(game, 20000, random);
    assert.equal(game.aim.durationMs, seconds * 1000);
  }
});

test('防禦單字只取本年級、4 個字母以內、只有字母', () => {
  const game = rules.createGame(WORDS);
  for (const grade of rules.GRADES) {
    for (const item of game.shortWords[grade]) {
      assert.match(item.target, /^[a-z]{1,4}$/i);
      if (grade !== 'all') assert.equal(item.grade, grade);
    }
    assert.ok(game.shortWords[grade].length);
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
  assert.equal(rules.start(game, { conn: people[0].conn, round: 1, bots: 0, speed: 'normal' }, 200), false);
  assert.equal(hpLost(game), 5);
  assert.equal(game.startedAt, 0);
  type(people[0], 235, 300);
  assert.equal(game.outcome, 'win');
  assert.equal(rules.again(game, { conn: people[0].conn, round: 1 }, 400), true);
  assert.equal(rules.again(game, { conn: people[1].conn, round: 1 }, 400), false);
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

test('沒擋下扣 1 格血，最少留 1 格；時間到沒打倒是魔王贏', () => {
  const { game, people, type } = room(1);
  type(people[0], 10, 1000);
  for (let now = 1000; now < 300000; now += 500) rules.tick(game, now, random);
  assert.equal(game.players.get(people[0].seat).hp, 1);
  assert.equal(game.phase, 'playing');
  rules.tick(game, 300000, random);
  assert.equal(game.outcome, 'lose');
  assert.equal(game.bossHp, 110);
  type(people[0], 500, 300100);
  assert.equal(game.bossHp, 110); // 結束後不再扣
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
  assert.equal(game.bossMax, 120);
  rules.report(game, { conn: 'late', round: 1, seq: 1, correct: 4, wrong: 0, recent: '1111', done: 0, took: 0 }, 6000, random);
  assert.equal(game.bossHp, 116);
});

test('格式不對的進度不收', () => {
  const { game, people, message } = room(1);
  for (const bad of [{ correct: -1 }, { correct: 1.5 }, { recent: '0x' }, { recent: '1'.repeat(31) }, { seq: 1e9 }]) {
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

test('真人接手假同學：打字的數字從零算起，愛心照舊，魔王血量不變', () => {
  const { game, start } = room(1, { begin: false });
  start(0, 3);
  const bot = [...game.players.values()].find(player => player.bot);
  Object.assign(bot, { correct: 40, wrong: 5, seq: 9, recent: '1101', hp: 3 });
  const bossHp = game.bossHp;
  assert.equal(rules.join(game, { seat: bot.seat, token: 'tokenreal', grade: '三年級', conn: 'conn-real' }, 60000).ok, true);
  const { me } = rules.view(game, 'conn-real', 61000);
  assert.deepEqual([me.correct, me.wrong, me.seq, me.recent, me.hp, me.activeMs], [0, 0, 0, '', 3, 1000]);
  assert.equal(game.bossHp, bossHp);
});
