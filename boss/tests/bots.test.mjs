import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../rules.mjs';
import { createBots } from '../bots.mjs';

const WORDS = ['on', 'cat', 'dog', 'fish', 'bird', 'apple', 'tiger', 'monkey'].map(word => ({ grade: '三年級', word, target: word, pic: true }));

// 固定的亂數，每次跑都一樣。
// 這裡看假同學的行為，用固定的數字建場：之後依模擬或試玩調難度，這些測試不會跟著壞。
const FIXED = {
  // 2026-12 調難度前的舊數字：下面的行為測試照它跑。實際用的數字在 rules.mjs 的表，另外有測試。
  LEVEL_HP_STEP: 0.25, HP_SMALL: [], DEFEND_SECONDS: { 三年級: 8, 四年級: 8, 五年級: 6, 六年級: 6, all: 8 },
  AREA_SECONDS: { 三年級: 12, 四年級: 12, 五年級: 9, 六年級: 9, all: 12 }, FOG_WORD: [3, 5],
  BADGE_ATTACK: 0.05, BADGE_HEARTS_PER: 1, BADGE_HEART_ATTACK: 0, SHIELD_STUN_SECONDS: 0, SPEEDS: { slow: 0.5, normal: 1, fast: 2 },
  HP_PER_PLAYER: { 三年級: 120, 四年級: 160, 五年級: 210, 六年級: 270, all: 120 },
  AREA_EVERY_SECONDS: 30, RAGE_AIM_EVERY_SECONDS: 15, RAGE_AREA_EVERY_SECONDS: 22, LONG_WORD: [5, 8],
};

const seeded = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// 一個不打字的真人加假同學，用假時間快轉一整場。
function simulate({ bots, speed, seed, numbers = FIXED }) {
  const random = seeded(seed);
  const game = rules.createGame(WORDS, numbers);
  rules.join(game, { seat: '30140', token: 'tokentoken', grade: '三年級', conn: 'me' }, 0);
  rules.setOnline(game, 'me', true, 0);
  rules.start(game, { round: 1, bots, speed }, 0);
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

test('固定測試數字：9 個假同學、每秒 1 個字母，打得完一場，有擋下也有沒擋下', () => {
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

test('固定測試數字：真人被瞄準時假同學會來救，但不是一秒內，也不是每次都救得到', () => {
  const random = seeded(7);
  let rescued = 0, missed = 0, fastest = Infinity;
  for (let round = 0; round < 40; round += 1) {
    const game = rules.createGame(WORDS, FIXED);
    rules.join(game, { seat: '30140', token: 'tokentoken', grade: '三年級', conn: 'me' }, 0);
    rules.setOnline(game, 'me', true, 0);
    rules.start(game, { round: 1, bots: 9, speed: 'normal' }, 0);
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

test('固定測試數字：假同學 0 個和 29 個都能開打，血量照人數算', () => {
  for (const bots of [0, 29]) {
    const { game } = simulate({ bots, speed: 'fast', seed: 3 });
    assert.equal(game.phase, 'over');
    assert.equal(game.bossMax / 1000, (bots + 1) * FIXED.HP_PER_PLAYER['三年級']);
  }
});

test('rules.mjs 的正式數字：假同學普通速度是每秒約 0.3 個字母，試玩的一場跑得完、打得掉魔王大半的血', () => {
  assert.equal(rules.RULES.SPEEDS.normal, 0.3);
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { game, results } = simulate({ bots: 9, speed: 'normal', seed, numbers: {} });
    assert.equal(game.phase, 'over');
    assert.ok(game.bossHp < game.bossMax / 2, `${game.bossHp} / ${game.bossMax}`);
    assert.ok(results.some(item => item.outcome === 'self'), '假同學有時自己擋下');
  }
});
