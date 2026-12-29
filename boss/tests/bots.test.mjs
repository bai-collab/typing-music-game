import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../rules.mjs';
import { createBots } from '../bots.mjs';

const WORDS = ['on', 'cat', 'dog', 'fish', 'bird'].map(word => ({ grade: '三年級', word, target: word }));

// 固定的亂數，每次跑都一樣。
const seeded = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// 一個不打字的真人加假同學，用假時間快轉一整場。
function simulate({ bots, speed, seed }) {
  const random = seeded(seed);
  const game = rules.createGame(WORDS);
  rules.join(game, { seat: '30140', token: 'tokentoken', grade: '三年級', conn: 'me' }, 0);
  rules.setOnline(game, 'me', true, 0);
  rules.start(game, { conn: 'me', round: 1, bots, speed }, 0);
  const runner = createBots(random);
  const results = [];
  let now = 0;
  while (game.phase === 'playing' && now < 400000) {
    now += 100;
    rules.tick(game, now, random);
    runner.step(game, now);
    if (game.last && game.last.id !== results.at(-1)?.id) results.push({ ...game.last, at: now });
  }
  return { game, now, results };
}

test('預設 9 個假同學、普通速度，打得完一場，有擋下也有沒擋下', () => {
  const all = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { game, now, results } = simulate({ bots: 9, speed: 'normal', seed });
    assert.equal(game.phase, 'over');
    assert.equal(game.outcome, 'win');
    assert.ok(now > 60000 && now < 300000, `${now} 毫秒`);
    all.push(...results);
  }
  const count = outcome => all.filter(item => item.outcome === outcome).length;
  assert.ok(count('self') > 0, '假同學有時自己擋下');
  assert.ok(count('rescued') > 0, '假同學有時被救到');
  assert.ok(count('missed') > 0, '假同學有時沒擋下');
});

test('真人被瞄準時假同學會來救，但不是一秒內，也不是每次都救得到', () => {
  const random = seeded(7);
  let rescued = 0, missed = 0, fastest = Infinity;
  for (let round = 0; round < 40; round += 1) {
    const game = rules.createGame(WORDS);
    rules.join(game, { seat: '30140', token: 'tokentoken', grade: '三年級', conn: 'me' }, 0);
    rules.setOnline(game, 'me', true, 0);
    rules.start(game, { conn: 'me', round: 1, bots: 9, speed: 'normal' }, 0);
    const runner = createBots(random);
    rules.aimMe(game, { conn: 'me', round: 1 });
    for (let now = 100; now <= 31000; now += 100) {
      rules.tick(game, now, random);
      runner.step(game, now);
      if (game.last?.seat === '30140') {
        if (game.last.outcome === 'rescued') {
          rescued += 1;
          fastest = Math.min(fastest, now - 20000);
        } else missed += 1;
        break;
      }
    }
  }
  assert.ok(rescued >= 5 && missed >= 5, `救到 ${rescued}、沒救到 ${missed}`);
  assert.ok(fastest > 2000, `最快 ${fastest} 毫秒`);
});

test('假同學 0 個和 29 個都能開打', () => {
  for (const bots of [0, 29]) {
    const { game } = simulate({ bots, speed: 'fast', seed: 3 });
    assert.equal(game.phase, 'over');
    assert.equal(game.bossMax, (bots + 1) * 120);
  }
});
