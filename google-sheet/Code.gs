/**
 * 打字音樂遊戲：把作答紀錄寫進這份試算表，一個學生一列。
 * 「單字紀錄」欄是 JSON，每個單字累計一筆，例如：
 *   {"cat":{"次數":2,"打錯":1,"秒數":8}}
 * 下一行讓這支程式只能碰這一份試算表，不能碰你其他的檔案。
 * @OnlyCurrentDoc
 */
const SHEET_NAME = '學生紀錄';
const HEADERS = ['班級座號', '最後練習時間', '完成次數', '打錯次數', '單字紀錄', '最長連續全對'];
const MAX_BATCH = 50;
// 登入碼是「班級座號_生日四碼」，例如 30100_0817；改版前只有五碼座號，舊網頁還會送，所以也收。
const STUDENT_ID = /^\d{5}(_\d{4})?$/;
const MAX_CELL = 49000; // Google 試算表一格最多 50000 字

function doPost(e) {
  try {
    const records = JSON.parse(e.postData.contents);
    if (records && records.progressOf) return reply({ ok: true, ...readProgress(String(records.progressOf)) });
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

// 給遊戲的圖鑑用：只回傳練過哪些單字、最長連續全對幾個字，不回傳打錯次數和時間。
function readProgress(studentId) {
  if (!STUDENT_ID.test(studentId)) throw new Error('登入碼不對');
  const none = { words: [], bestStreak: 0 };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) return none;
  const index = readIds(sheet).indexOf(studentId);
  if (index < 0) return none;
  const row = sheet.getRange(index + 1, 1, 1, HEADERS.length).getValues()[0];
  return { words: Object.keys(JSON.parse(row[4] || '{}')), bestStreak: Number(row[5]) || 0 };
}

const readIds = sheet => sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(row => String(row[0]));

// 網址是公開的，任何人都能送資料進來，所以格式不對的一律不收。
function readRecord(record, now) {
  const r = record || {};
  const studentId = String(r.studentId);
  const word = String(r.word);
  if (!STUDENT_ID.test(studentId)) return null;
  if (!/^[A-Za-z][A-Za-z0-9 '().\/-]{0,39}$/.test(word)) return null;
  if (![r.secondsAgo, r.seconds, r.errors].every(n => Number.isInteger(n) && n >= 0)) return null;
  const streak = r.streak === undefined ? 0 : r.streak; // 還開著舊版網頁的學生不會送這一項
  if (!Number.isInteger(streak) || streak < 0) return null;
  return {
    studentId,
    word,
    finishedAt: new Date(now - Math.min(r.secondsAgo, 86400) * 1000),
    seconds: Math.min(r.seconds, 86400),
    errors: Math.min(r.errors, 9999),
    streak: Math.min(streak, 9999),
  };
}

// 全班同時送也要排隊寫，才不會互相蓋掉。回傳實際存進去的筆數。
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

// 把新的作答加進這個學生原本的紀錄。原本的 JSON 壞掉或會超過一格上限時不寫，保留原樣。
function mergeRow(studentId, oldRow, records) {
  let words = {};
  if (oldRow && oldRow[4]) {
    try {
      words = JSON.parse(oldRow[4]);
    } catch (error) {
      return null;
    }
  }
  let last = oldRow && oldRow[1] instanceof Date ? oldRow[1] : records[0].finishedAt;
  for (const r of records) {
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
  return [studentId, last, total('次數'), total('打錯'), json, bestStreak];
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
  // 第 2 版的分頁只有五欄，在後面插入第六欄；老師自己寫在右邊的東西會往右移，不會被蓋掉。
  const lastHeader = HEADERS[HEADERS.length - 1];
  if (sheet.getRange(1, HEADERS.length).getValues()[0][0] !== lastHeader) {
    sheet.insertColumnAfter(HEADERS.length - 1);
    sheet.getRange(1, HEADERS.length).setValues([[lastHeader]]);
  }
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// 用瀏覽器打開部署網址時會看到這行字。改版後看到「第 4 版」才代表更新成功。
function doGet() {
  return ContentService.createTextOutput('打字音樂遊戲的紀錄服務正常（第 4 版：登入碼加上生日）');
}
