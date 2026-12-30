// 假同學：試玩和難度模擬用。它們走和真學生一樣的入口（rules 的 report 和 shield），服務不替它們開後門。
import { report, shield, wordFor, areaWordFor, saveWordFor, rescueDuty } from './rules.mjs';

// ---------- 假同學的個性 ----------
export const BOTS = {
  // 三年級一班 19 人實測的最小、四分之一、中位、四分之三、最大值（2026-12-29，只有統計）。
  SPEED_QUANTILES: [0.14, 0.20, 0.29, 0.41, 0.61],    // 每秒打對幾個字母（含看圖和想拼法）
  ACCURACY_QUANTILES: [0.69, 0.83, 0.92, 0.96, 0.98], // 打對字母 ÷ 打對加打錯
  WORD_LETTERS: 4,            // 平常的單字平均幾個字母（用來算打完幾個字）
  THINK_SECONDS: [0.5, 1.5],  // 換上短字後多久才發現（看字和想拼法已經算在打字速度裡）
  DISTRACTED_CHANCE: 0.1,     // 被瞄準時分心的機率
  DISTRACTED_SECONDS: [3, 6], // 分心多等幾秒
  AREA_DISTRACTED_CHANCE: 0.1,
  FOG_THINK_SECONDS: [1, 4],  // 黑霧要回想拼法，多花幾秒
  HELPERS_MAX: 5,             // 每次瞄準隨機 0 到這麼多個假同學去救（不是每次都救得到）
  SAVERS_MAX: 3,              // 有人倒下時，每一輪隨機 0 到這麼多個假同學去救
  HELP_SECONDS: [1.5, 4],     // 去救的人看到提示後多久才按 Enter
  SAVE_AGAIN_SECONDS: 6,      // 倒下的人還沒被救起來，幾秒後再有一輪人去救
  SHIELD_CHANCE: 0.6,         // 有護盾的假同學看到預告時去開的機率
};

// 照百分位數抽一個值：u 是 0 到 1，相鄰兩個百分位之間直線內插。
export function quantile(list, u) {
  const spot = u * (list.length - 1), low = Math.min(list.length - 2, Math.floor(spot));
  return list[low] + (list[low + 1] - list[low]) * (spot - low);
}

// game.speed 是「中位學生每秒打對幾個字母」；每個假同學再依實測分布各自快一點或慢一點。
// profile(seat) 給 [速度抽籤值, 正確率抽籤值]（模擬用，讓同一個種子就是同一班人）；沒給就自己抽。
export function createBots(random, { profile } = {}) {
  const minds = new Map(); // 座號 → 這一場的狀態
  const saves = new Map(); // 倒下編號 → 下一輪什麼時候
  let round = 0, plannedAim = 0, plannedArea = 0, plannedShield = 0, tempLetters = 0;
  const between = ([low, high]) => low + random() * (high - low);

  // 打 n 個鍵。
  function type(game, mind, keys) {
    for (let i = 0; i < keys; i += 1) {
      const right = random() < mind.accuracy;
      if (right) {
        mind.correct += 1;
        mind.run += 1;
        mind.streak = Math.max(mind.streak, mind.run);
        if (++mind.letters >= BOTS.WORD_LETTERS) {
          mind.letters = 0;
          mind.words += 1;
        }
      } else {
        mind.wrong += 1;
        mind.run = 0;
      }
      mind.recent = (mind.recent + (right ? '1' : '0')).slice(-game.rules.RECENT_LETTERS);
    }
  }

  // 排一個「幾秒後打完」的工作。
  function work(mind, game, id, word, think, now) {
    const took = Math.round((think + word.target.length / (game.speed * mind.pace)) * 1000);
    mind.job = { id, at: now + took, took, letters: word.target.length };
  }

  function planAim(game, bots, now) {
    const { aim } = game;
    plannedAim = aim.id;
    const target = bots.find(mind => mind.player.seat === aim.seat);
    if (target) {
      const wait = between(BOTS.THINK_SECONDS) + (random() < BOTS.DISTRACTED_CHANCE ? between(BOTS.DISTRACTED_SECONDS) : 0);
      work(target, game, aim.id, wordFor(game, target.player), wait, now);
    }
    // 和真的學生畫面一樣：分組時只有被分去救被瞄準的人會按。
    const others = bots.filter(mind => mind !== target && !mind.player.down && rescueDuty(game, mind.player) === 'aim');
    const helpers = Math.floor(random() * (BOTS.HELPERS_MAX + 1));
    for (let i = 0; i < helpers && others.length; i += 1) {
      const [helper] = others.splice(Math.floor(random() * others.length), 1);
      work(helper, game, aim.id, wordFor(game, helper.player), between(BOTS.HELP_SECONDS), now);
    }
  }

  function planArea(game, bots, now) {
    const { area } = game;
    plannedArea = area.id;
    for (const mind of bots) {
      if (mind.player.down) continue;
      const wait = between(BOTS.THINK_SECONDS) + (area.kind === 'fog' ? between(BOTS.FOG_THINK_SECONDS) : 0) +
        (random() < BOTS.AREA_DISTRACTED_CHANCE ? between(BOTS.DISTRACTED_SECONDS) : 0);
      work(mind, game, area.id, areaWordFor(game, mind.player), wait, now);
    }
  }

  function planSaves(game, bots, now) {
    for (const ghost of game.players.values()) {
      if (!ghost.down || now < (saves.get(ghost.down.id) ?? 0)) continue;
      saves.set(ghost.down.id, now + BOTS.SAVE_AGAIN_SECONDS * 1000);
      // 有人正被瞄準時，只有畫面上看到「去救倒下的人」的人會來。
      const free = bots.filter(mind => mind.player !== ghost && !mind.player.down && !mind.job && !ghost.down.helpers.has(mind.player.seat) &&
        rescueDuty(game, mind.player) === 'ghost');
      const helpers = Math.floor(random() * (BOTS.SAVERS_MAX + 1));
      for (let i = 0; i < helpers && free.length; i += 1) {
        const [helper] = free.splice(Math.floor(random() * free.length), 1);
        work(helper, game, ghost.down.id, saveWordFor(game, ghost, helper.player), between(BOTS.HELP_SECONDS), now);
      }
    }
  }

  const stillThere = (game, id) => game.aim?.id === id || game.area?.id === id || [...game.players.values()].some(player => player.down?.id === id);

  return {
    // 到目前為止，打完的防禦、救援、範圍技單字一共幾個字母（統計用）。
    tempLetters: () => tempLetters,
    step(game, now) {
      if (game.phase !== 'playing') return;
      if (round !== game.round) {
        round = game.round;
        minds.clear();
        saves.clear();
      }
      const bots = [...game.players.values()].filter(player => player.bot).map(player => {
        let mind = minds.get(player.seat);
        if (!mind) {
          const [speedDraw, accuracyDraw] = profile?.(player.seat) ?? [random(), random()];
          mind = { accuracy: quantile(BOTS.ACCURACY_QUANTILES, accuracyDraw), pace: quantile(BOTS.SPEED_QUANTILES, speedDraw) / BOTS.SPEED_QUANTILES[2], credit: 0, typedAt: now, sentAt: now,
            seq: 0, correct: 0, wrong: 0, recent: '', words: 0, letters: 0, run: 0, streak: 0, done: [], job: null };
          minds.set(player.seat, mind);
        }
        mind.player = player;
        return mind;
      });
      if (game.aim && game.aim.id !== plannedAim) planAim(game, bots, now);
      if (game.area?.state === 'answer' && game.area.id !== plannedArea) planArea(game, bots, now);
      if (game.area?.state === 'warn' && game.area.id !== plannedShield && !game.shield.used) {
        plannedShield = game.area.id;
        const holder = bots.find(mind => mind.player.badges.shield > 0);
        if (holder && random() < BOTS.SHIELD_CHANCE) shield(game, { conn: holder.player.conn, round: game.round, area: game.area.id }, now);
      }
      planSaves(game, bots, now);
      for (const mind of bots) {
        mind.credit += (now - mind.typedAt) / 1000 * game.speed * mind.pace / mind.accuracy; // 按鍵數（含打錯）
        mind.typedAt = now;
        const keys = Math.floor(mind.credit);
        mind.credit -= keys;
        type(game, mind, keys);
        let finished = false;
        if (mind.job) {
          if (!stillThere(game, mind.job.id)) mind.job = null;
          else if (now >= mind.job.at) {
            mind.done = [...mind.done, { id: mind.job.id, took: mind.job.took }].slice(-game.rules.DONE_KEPT);
            tempLetters += mind.job.letters;
            mind.job = null;
            finished = true;
          }
        }
        if (!finished && now - mind.sentAt < game.rules.REPORT_MS) continue;
        mind.sentAt = now;
        mind.seq += 1;
        report(game, { conn: mind.player.conn, round: game.round, seq: mind.seq, correct: mind.correct, wrong: mind.wrong,
          recent: mind.recent, words: mind.words, missed: 0, streak: mind.streak, done: mind.done }, now, random);
        if (game.phase !== 'playing') return;
      }
    },
  };
}
