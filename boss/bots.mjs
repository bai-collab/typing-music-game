// 假同學：試玩時用。它們走和真學生一樣的入口（rules 的 report），服務不替它們開後門。
import { report, wordFor, RULES } from './rules.mjs';

// ---------- 假同學的個性 ----------
export const BOTS = {
  ACCURACY: [0.80, 0.97],     // 每個假同學打對的機率，各自抽一個
  SPEED_SPREAD: [0.85, 1.15], // 每個假同學的速度是設定值的幾倍
  THINK_SECONDS: [0.8, 2.5],  // 被瞄準後愣多久才開始打
  DISTRACTED_CHANCE: 0.3,     // 被瞄準時分心的機率
  DISTRACTED_SECONDS: [4, 7], // 分心多等幾秒
  HELPERS_MAX: 5,             // 每次瞄準隨機 0 到這麼多個假同學去救（不是每次都救得到）
  HELP_SECONDS: [1.5, 4],     // 去救的人看到提示後多久才按 Enter
};

export function createBots(random) {
  const minds = new Map(); // 座號 → 這一場的狀態
  let round = 0, plannedAim = 0;
  const between = ([low, high]) => low + random() * (high - low);

  // 打 n 個鍵。
  function type(mind, accuracy, keys) {
    for (let i = 0; i < keys; i += 1) {
      const right = random() < accuracy;
      if (right) mind.correct += 1;
      else mind.wrong += 1;
      mind.recent = (mind.recent + (right ? '1' : '0')).slice(-RULES.RECENT_LETTERS);
    }
  }

  // 新的瞄準出現時，決定誰要做什麼、幾點打完。
  function plan(game, bots, now) {
    const { aim } = game;
    plannedAim = aim.id;
    const typingMs = mind => wordFor(game, mind.player).target.length / (game.speed * mind.pace) / mind.accuracy * 1000;
    const target = bots.find(mind => mind.player.seat === aim.seat);
    if (target) {
      const wait = between(BOTS.THINK_SECONDS) + (random() < BOTS.DISTRACTED_CHANCE ? between(BOTS.DISTRACTED_SECONDS) : 0);
      const took = Math.round(wait * 1000 + typingMs(target));
      target.job = { id: aim.id, from: now, at: now + took, took };
    }
    const others = bots.filter(mind => mind !== target);
    const helpers = Math.floor(random() * (BOTS.HELPERS_MAX + 1));
    for (let i = 0; i < helpers && others.length; i += 1) {
      const [helper] = others.splice(Math.floor(random() * others.length), 1);
      const took = Math.round(between(BOTS.HELP_SECONDS) * 1000 + typingMs(helper));
      helper.job = { id: aim.id, from: now, at: now + took, took };
    }
  }

  return {
    step(game, now) {
      if (game.phase !== 'playing') return;
      if (round !== game.round) {
        round = game.round;
        minds.clear();
      }
      const bots = [...game.players.values()].filter(player => player.bot).map(player => {
        let mind = minds.get(player.seat);
        if (!mind) {
          mind = { accuracy: between(BOTS.ACCURACY), pace: between(BOTS.SPEED_SPREAD), credit: 0, typedAt: now, sentAt: now,
            seq: 0, correct: 0, wrong: 0, recent: '', done: 0, took: 0, job: null };
          minds.set(player.seat, mind);
        }
        mind.player = player;
        return mind;
      });
      if (game.aim && game.aim.id !== plannedAim) plan(game, bots, now);
      for (const mind of bots) {
        mind.credit += (now - mind.typedAt) / 1000 * game.speed * mind.pace;
        mind.typedAt = now;
        const keys = Math.floor(mind.credit);
        mind.credit -= keys;
        type(mind, mind.accuracy, keys);
        let finished = false;
        if (mind.job) {
          if (game.aim?.id !== mind.job.id) mind.job = null;
          else if (now >= mind.job.at) {
            Object.assign(mind, { done: mind.job.id, took: mind.job.took, job: null });
            finished = true;
          }
        }
        if (!finished && now - mind.sentAt < RULES.REPORT_MS) continue;
        mind.sentAt = now;
        mind.seq += 1;
        report(game, { conn: mind.player.conn, round: game.round, seq: mind.seq, correct: mind.correct, wrong: mind.wrong,
          recent: mind.recent, done: mind.done, took: mind.took }, now, random);
        if (game.phase !== 'playing') return;
      }
    },
  };
}
