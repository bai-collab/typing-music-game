// 對戰規則：打對字母就攻擊對手，打錯會讓對手生氣，怒氣滿了就換它攻擊玩家。

const PLAYER_HP = 5;      // 玩家幾格血
const ANGER_MAX = 10;     // 打錯幾次，對手就攻擊
const CLEAN_CALM = 1;     // 整個字都沒打錯，怒氣降多少
const HEAL_STREAK = 10;   // 連續幾個字沒打錯，補一格血
const COMBO_BIG = 20;     // 連續打對幾個字母，特效變大
const OVER_DELAY = 900;   // 被打倒後，過多久出現結束畫面

// onRestart：按「再玩一次」時呼叫；playTone：發出一個聲音。
function createBattle({ onRestart, playTone }) {
  const find = id => document.getElementById(id);
  const arena = find('battle'), playerCanvas = find('player-sprite'), enemyCanvas = find('word-sprite');
  const dialog = find('over-dialog');
  const enemyView = createSpriteView(enemyCanvas, 0.6); // 對手面向左邊的玩家
  const effects = createEffects(find('battle-fx'));
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let hp, anger, combo, bestCombo, defeated, mistakes; // 這一回合的狀況
  let enemyHp = 0, enemyMax = 0, effect = EFFECTS[0];

  playerCanvas.width = SPRITE_W;
  playerCanvas.height = SPRITE_H;
  drawSprite(playerCanvas, PLAYER, -0.7);

  // 換姿勢：平常播動畫；電腦關掉動畫效果時，直接停在 still 的樣子一下子。
  function pose(element, frames, still, duration) {
    element.animate(calm.matches ? [still, still] : frames, { duration });
  }

  function setBar(id, value, most, text) {
    find(id).style.width = `${value / most * 100}%`;
    find(`${id}-text`).textContent = text;
  }

  function render() {
    setBar('enemy-hp', enemyHp, enemyMax || 1, `${enemyHp} / ${enemyMax}`);
    setBar('enemy-anger', anger, ANGER_MAX, `${anger} / ${ANGER_MAX}`);
    find('enemy-anger').classList.toggle('hot', anger >= ANGER_MAX - 3);
    find('player-hp').replaceChildren(...Array.from({ length: PLAYER_HP }, (_, n) => {
      const heart = document.createElement('i');
      heart.className = n < hp ? 'full' : '';
      return heart;
    }));
    find('player-hp').setAttribute('aria-label', `血量 ${hp} / ${PLAYER_HP}`);
    find('combo').textContent = combo > 1 ? `連擊 ${combo}` : '';
  }

  function reset() {
    hp = PLAYER_HP;
    anger = combo = bestCombo = defeated = 0;
    mistakes = new Map();
    render();
  }

  // 同一個單字每次都遇到同一隻怪物。
  const monsterFor = word => MONSTERS[[...word].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % MONSTERS.length];

  function attackPlayer() {
    anger = 0;
    hp -= 1;
    effects.play(CLAW, enemyCanvas, playerCanvas, 1.2);
    pose(enemyCanvas, [{ transform: 'none' }, { transform: 'translateX(-60px) scale(1.2)', offset: 0.4 }, { transform: 'none' }], { transform: 'translateX(-24px) scale(1.15)' }, 420);
    pose(playerCanvas, [{ filter: 'none', transform: 'none' }, { filter: 'brightness(1.6) saturate(3) hue-rotate(-30deg)', transform: 'translateX(-14px) rotate(-6deg)', offset: 0.5 }, { filter: 'none', transform: 'none' }], { filter: 'brightness(1.6) saturate(3)', transform: 'rotate(-10deg)' }, 520);
    playTone(98);
    if (hp > 0) return;
    playerCanvas.classList.add('down');
    setTimeout(showOver, OVER_DELAY);
  }

  function showOver() {
    find('over-defeated').textContent = defeated;
    find('over-combo').textContent = bestCombo;
    const hardest = [...mistakes].sort(([, a], [, b]) => b.count - a.count).slice(0, 5);
    find('over-words').replaceChildren(...hardest.map(([word, { meaning, count }]) => {
      const item = document.createElement('li'), name = document.createElement('b');
      name.textContent = word;
      item.append(name, ` ${meaning}　打錯 ${count} 次`);
      return item;
    }));
    // 學生可能還在打字，等一下才能按，免得不小心按掉
    const again = find('over-again');
    again.disabled = true;
    dialog.showModal();
    setTimeout(() => { again.disabled = false; again.focus(); }, 800);
  }

  find('over-again').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    find('over-again').blur();
    playerCanvas.classList.remove('down');
    reset();
    onRestart();
  });
  reset();

  return {
    isOver: () => hp <= 0,

    // 換下一個單字：有圖的單字，圖就是對手；沒有圖的派怪物上場。
    meet({ word, target }) {
      enemyCanvas.getAnimations().forEach(animation => animation.cancel());
      enemyView.show(Object.hasOwn(SPRITES, word) ? word : monsterFor(word));
      enemyMax = enemyHp = target.length;
      const others = EFFECTS.filter(item => item !== effect);
      effect = others[floor(Math.random() * others.length)];
      render();
    },

    // 打對一個字母。最後一個字母打倒對手，回傳這次用的特效名稱。
    hit() {
      enemyHp -= 1;
      combo += 1;
      bestCombo = max(bestCombo, combo);
      const isLast = enemyHp === 0;
      effects.play(effect, playerCanvas, enemyCanvas, isLast ? 1.6 : combo >= COMBO_BIG ? 1.25 : 0.9);
      pose(playerCanvas, [{ transform: 'none' }, { transform: 'translateX(12px)', offset: 0.3 }, { transform: 'none' }], { transform: 'translateX(8px)' }, 200);
      if (isLast) {
        defeated += 1;
        enemyCanvas.animate(calm.matches ? [{ opacity: 0.25 }, { opacity: 0.25 }]
          : [{ transform: 'none', opacity: 1, offset: 0 }, { transform: 'none', opacity: 1, filter: 'brightness(1.8)', offset: 0.35 }, { transform: 'translateY(24px) scale(.5)', opacity: 0, offset: 1 }],
        { duration: 520, fill: 'forwards' });
      } else {
        pose(enemyCanvas, [{ transform: 'none', filter: 'none' }, { transform: 'translateX(10px)', filter: 'brightness(1.7)', offset: 0.6 }, { transform: 'none', filter: 'none' }], { filter: 'brightness(1.5)' }, 260);
      }
      render();
      return effect.name;
    },

    // 打錯一個字母。回傳這次有沒有被攻擊。
    miss({ word, meaning }) {
      const count = (mistakes.get(word)?.count ?? 0) + 1;
      mistakes.set(word, { meaning, count });
      combo = 0;
      anger += 1;
      const attacked = anger >= ANGER_MAX;
      if (attacked) attackPlayer();
      else pose(enemyCanvas, [{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { transform: 'scale(1.06)' }, 180);
      render();
      return attacked;
    },

    // 整個字都沒打錯。streak 是連續幾個字沒打錯；回傳有沒有補血。
    clean(streak) {
      anger = max(0, anger - CLEAN_CALM);
      const healed = streak % HEAL_STREAK === 0 && hp < PLAYER_HP;
      if (healed) hp += 1;
      render();
      return healed;
    },

    hp: () => hp,
  };
}
