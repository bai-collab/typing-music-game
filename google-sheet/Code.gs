/**
 * 打字音樂遊戲：把作答紀錄寫進這份試算表，一個學生一列。
 * 「單字紀錄」欄是 JSON，每個單字累計一筆，例如：
 *   {"cat":{"次數":2,"打錯":1,"秒數":8}}
 * 「房間」欄也是 JSON：每樣東西擺在哪一格、朝哪個方向，以及牆上掛的徽章。
 * 「最近收過的編號」欄用來認出網路不穩時重送的紀錄，避免重複計算。
 * 下一行讓這支程式只能碰這一份試算表，不能碰你其他的檔案。
 * @OnlyCurrentDoc
 */
const SHEET_NAME = '學生紀錄';
const HEADERS = ['班級座號', '最後練習時間', '完成次數', '打錯次數', '單字紀錄', '最長連續全對', '房間', '最近收過的編號'];
const MAX_BATCH = 50;
// 登入碼是「班級座號_生日四碼」，例如 30105_0817；改版前只有五碼座號，舊網頁還會送，所以也收。
const STUDENT_ID = /^\d{5}(_\d{4})?$/;
const RECORD_ID = /^[0-9a-f]{16}$/;
const MAX_RECENT_IDS = 200; // 每個學生記住最近幾筆的編號；要比一批的筆數多
const MAX_CELL = 49000; // Google 試算表一格最多 50000 字
const WORD = /^[A-Za-z][A-Za-z0-9 '().\/-]{0,39}$/;
const ROOM_CELLS = 8;   // 房間地板每邊幾格，要和 room.js 一樣
const WALL_SLOTS = 14;  // 牆上可以掛幾個徽章，要和 room.js 一樣

function doPost(e) {
  try {
    const records = JSON.parse(e.postData.contents);
    if (records && records.progressOf) return reply({ ok: true, ...readProgress(String(records.progressOf)) });
    if (records && records.roomOf) {
      saveRoom(String(records.roomOf), readRoom(records.room));
      return reply({ ok: true });
    }
    if (!Array.isArray(records) || records.length < 1 || records.length > MAX_BATCH) throw new Error('筆數不對');
    // 格式不對的那幾筆跳過，其他照樣寫入。
    const now = Date.now();
    const valid = records.map(record => readRecord(record, now)).filter(record => record);
    const saved = valid.length ? saveRecords(valid) : 0;
    return reply({ ok: true, skipped: records.length - saved });
  } catch (error) {
    return reply({ ok: false, error: error.message });
  }
}

// 給遊戲的圖鑑和房間用：回傳練過哪些單字、最長連續全對幾個字、房間的擺設，不回傳打錯次數和時間。
function readProgress(studentId) {
  if (!STUDENT_ID.test(studentId)) throw new Error('登入碼不對');
  const none = { words: [], bestStreak: 0, room: null };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) return none;
  const index = readIds(sheet).indexOf(studentId);
  if (index < 0) return none;
  const row = sheet.getRange(index + 1, 1, 1, HEADERS.length).getValues()[0];
  let room = null;
  try {
    room = readRoom(JSON.parse(row[6]));
  } catch (error) {
    // 還沒佈置過，或那一格被改壞了，就當作空房間。
  }
  return { words: Object.keys(JSON.parse(row[4] || '{}')), bestStreak: Number(row[5]) || 0, room };
}

// 檢查房間的格式，只留下需要的內容；格式不對就報錯。
function readRoom(room) {
  const inRange = (n, end) => Number.isInteger(n) && n >= 0 && n < end;
  const items = Object.entries(room.items);
  const badges = room.badges;
  const cells = new Set(items.map(([, [i, j]]) => i + ',' + j));
  if (cells.size !== items.length) throw new Error('有東西疊在同一格');
  for (const [word, place] of items) {
    const [i, j, turn] = place;
    if (!WORD.test(word) || place.length !== 3 || !inRange(i, ROOM_CELLS) || !inRange(j, ROOM_CELLS) || !inRange(turn, 4)) throw new Error('擺放的位置不對');
  }
  if (!Array.isArray(badges) || badges.length > WALL_SLOTS || !badges.every(badge => badge === null || /^[0-9\u4e00-\u9fff]{1,6}$/.test(badge))) throw new Error('徽章不對');
  return { items: Object.fromEntries(items), badges };
}

// 只有已經有作答紀錄的學生才能存房間。
function saveRoom(studentId, room) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet();
    const index = STUDENT_ID.test(studentId) ? readIds(sheet).indexOf(studentId) : -1;
    if (index < 0) throw new Error('還沒有這個學生的紀錄');
    sheet.getRange(index + 1, HEADERS.indexOf('房間') + 1).setValues([[JSON.stringify(room)]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

const readIds = sheet => sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(row => String(row[0]));

// 網址是公開的，任何人都能送資料進來，所以格式不對的一律不收。
function readRecord(record, now) {
  const r = record || {};
  const studentId = String(r.studentId);
  const word = String(r.word);
  if (!STUDENT_ID.test(studentId)) return null;
  if (!WORD.test(word)) return null;
  if (![r.secondsAgo, r.seconds, r.errors].every(n => Number.isInteger(n) && n >= 0)) return null;
  const streak = r.streak === undefined ? 0 : r.streak; // 還開著舊版網頁的學生不會送這一項
  if (!Number.isInteger(streak) || streak < 0) return null;
  if (r.id !== undefined && !RECORD_ID.test(r.id)) return null; // 舊版網頁也不會送編號，照收但認不出重送
  return {
    id: r.id,
    studentId,
    word,
    finishedAt: new Date(now - Math.min(r.secondsAgo, 86400) * 1000),
    seconds: Math.min(r.seconds, 86400),
    errors: Math.min(r.errors, 9999),
    streak: Math.min(streak, 9999),
  };
}

// 全班同時送也要排隊寫，才不會互相蓋掉。回傳存好的筆數，以前就收過的也算存好。
function saveRecords(records) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet();
    const ids = readIds(sheet);
    let saved = 0;
    for (const studentId of new Set(records.map(r => r.studentId))) {
      const mine = records.filter(r => r.studentId === studentId);
      let index = ids.indexOf(studentId);
      const isNew = index < 0;
      if (isNew) index = ids.length;
      const oldRow = isNew ? null : sheet.getRange(index + 1, 1, 1, HEADERS.length).getValues()[0];
      const newRow = mergeRow(studentId, oldRow, mine);
      if (!newRow) continue;
      if (isNew) ids.push(studentId);
      sheet.getRange(index + 1, 1).setNumberFormat('@');
      sheet.getRange(index + 1, 1, 1, HEADERS.length).setValues([newRow]);
      saved += mine.length;
    }
    SpreadsheetApp.flush();
    return saved;
  } finally {
    lock.releaseLock();
  }
}

// 把新的作答加進這個學生原本的紀錄，收過的編號不再加。編號和次數寫在同一列、一次寫入，才不會只存到一半。
// 原本的 JSON 壞掉或會超過一格上限時不寫，保留原樣。
function mergeRow(studentId, oldRow, records) {
  let words = {};
  if (oldRow && oldRow[4]) {
    try {
      words = JSON.parse(oldRow[4]);
    } catch (error) {
      return null;
    }
  }
  const recentIds = readRecentIds(oldRow);
  let last = oldRow && oldRow[1] instanceof Date ? oldRow[1] : records[0].finishedAt;
  for (const r of records) {
    if (r.id && recentIds.includes(r.id)) continue;
    if (r.id) recentIds.push(r.id);
    if (!Object.prototype.hasOwnProperty.call(words, r.word)) words[r.word] = { 次數: 0, 打錯: 0, 秒數: 0 };
    words[r.word].次數 += 1;
    words[r.word].打錯 += r.errors;
    words[r.word].秒數 += r.seconds;
    if (r.finishedAt > last) last = r.finishedAt;
  }
  const json = JSON.stringify(words);
  if (json.length > MAX_CELL) return null;
  const total = key => Object.values(words).reduce((sum, word) => sum + word[key], 0);
  const bestStreak = Math.max(Number(oldRow && oldRow[5]) || 0, ...records.map(r => r.streak));
  return [studentId, last, total('次數'), total('打錯'), json, bestStreak, (oldRow && oldRow[6]) || '',
    JSON.stringify(recentIds.slice(-MAX_RECENT_IDS))];
}

// 還沒有編號，或那一格被改壞了，就當作沒收過，不影響存成績。
function readRecentIds(oldRow) {
  try {
    const ids = JSON.parse(oldRow[7]);
    return Array.isArray(ids) ? ids : [];
  } catch (error) {
    return [];
  }
}

function getSheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange('B:B').setNumberFormat('yyyy/mm/dd hh:mm:ss');
  }
  // 第 2 版的分頁只有前五欄，後來多的欄位在這裡補插；老師自己寫在右邊的東西會往右移，不會被蓋掉。
  for (let column = 6; column <= HEADERS.length; column++) {
    if (sheet.getRange(1, column).getValues()[0][0] === HEADERS[column - 1]) continue;
    sheet.insertColumnAfter(column - 1);
    sheet.getRange(1, column).setValues([[HEADERS[column - 1]]]);
  }
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// 用瀏覽器打開部署網址時會看到這行字。改版後看到「第 6 版」才代表更新成功。
function doGet() {
  return ContentService.createTextOutput('打字音樂遊戲的紀錄服務正常（第 6 版：重送的紀錄不會重複計算）');
}
