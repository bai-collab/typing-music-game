// 自動試打：網址結尾是 /auto 的那一頁才有。自己登入、加入大魔王、打字，老師不用一台一台輸入。
// 只有 start-boss-auto.cmd 啟動的服務會送出這個檔案；全班版沒有，學生不能用它代打。不存成績。
(async () => {
  const find = id => document.getElementById(id);
  const visible = id => Boolean(find(id)) && !find(id).hidden;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const chance = part => Math.random() < part;
  // 三年級一班實測的速度（每秒打對幾個字母）和正確率，由慢到快；每台抽一個位置。
  const SPEEDS = [0.14, 0.20, 0.29, 0.41, 0.61], RIGHT = [0.69, 0.83, 0.92, 0.96, 0.98];
  const draw = list => {
    const spot = Math.random() * (list.length - 1), low = Math.floor(spot);
    return list[low] + (list[low + 1] - list[low]) * (spot - low);
  };
  const speed = draw(SPEEDS), right = draw(RIGHT);
  const press = key => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  // 和 client.js 進場時用同一個代號，同一個分頁重新整理就會拿回同一個座號。
  function tabToken() {
    const random = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
    try {
      if (!sessionStorage.getItem('typing-boss-token')) sessionStorage.setItem('typing-boss-token', random);
      return sessionStorage.getItem('typing-boss-token');
    } catch { return random; }
  }

  // 要到座號才回來；連不上或人數滿了就隔 3 秒再問。
  async function askSeat() {
    const token = tabToken();
    for (;;) {
      try {
        const response = await fetch('api/auto', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }), signal: AbortSignal.timeout(3000) });
        const reply = await response.json();
        if (reply.ok) return reply.seat;
        find('student-id-help').textContent = '人數滿了，這台先等著，有空位會自己進去。';
      } catch {
        find('student-id-help').textContent = '連不上老師的電腦，會自己再試。';
      }
      await wait(3000);
    }
  }

  find('student-id').value = `${await askSeat()}_0101`; // 假的生日，只是為了通過登入檢查
  find('sound-toggle').click(); // 整間教室一起出聲會很吵
  find('start-game').click();

  let tries = 0;
  for (;;) {
    if (visible('boss-note')) find('boss-back').click(); // 服務重開過，回去再加入
    if (visible('boss-choice')) {
      find('record-status').textContent = '自動試打：這台會自己打字，不存成績。';
      if (tries >= 5) { // 座號一直進不去：確定連得上老師的電腦，再重新要一個
        await askSeat();
        location.reload();
        return;
      }
      tries += 1;
      find('boss-join').click();
      await wait(2000 + Math.random() * 1000);
      continue;
    }
    tries = 0;
    if (!document.body.classList.contains('boss-playing')) {
      await wait(500);
      continue;
    }
    await wait((0.5 + Math.random()) * 1000 / speed * right); // speed 只算打對的，所以每個鍵要快一點
    if (!document.body.classList.contains('boss-playing')) continue;
    if (visible('boss-shield') && chance(0.3)) find('boss-shield').click();
    const alert = find('boss-alert');
    if (!alert.hidden && alert.classList.contains('call') && alert.textContent.includes('按 Enter') && chance(0.15)) press('Enter');
    const letter = activeWord.target[typedCount];
    if (letter) press(chance(right) ? letter : letter.toLowerCase() === 'x' ? 'z' : 'x');
  }
})();
