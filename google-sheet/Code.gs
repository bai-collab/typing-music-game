/**
 * 打字音樂遊戲：把作答紀錄寫進這份試算表。
 * 下一行讓這支程式只能碰這一份試算表，不能碰你其他的檔案。
 * @OnlyCurrentDoc
 */
const SHEET_NAME = '作答紀錄';
const HEADERS = ['完成時間', '班級座號', '年級', '單字', '秒數', '打錯次數'];
const MAX_BATCH = 50;
const MAX_ROWS = 200000;

function doPost(e) {
  try {
    const records = JSON.parse(e.postData.contents);
    if (!Array.isArray(records) || records.length < 1 || records.length > MAX_BATCH) throw new Error('筆數不對');
    // 格式不對的那幾筆跳過，其他照樣寫入。
    const now = Date.now();
    const rows = records.map(record => toRow(record, now)).filter(row => row);
    if (rows.length) writeRows(rows);
    return reply({ ok: true, skipped: records.length - rows.length });
  } catch (error) {
    return reply({ ok: false, error: error.message });
  }
}

// 網址是公開的，任何人都能送資料進來，所以格式不對的一律不收。
// 年級和單字都不能用「=」開頭，不會變成公式。
function toRow(record, now) {
  const r = record || {};
  const studentId = String(r.studentId);
  const grade = String(r.grade);
  const word = String(r.word);
  if (!/^\d{5}$/.test(studentId)) return null;
  if (!/^[\u4e00-\u9fffA-Za-z0-9]{1,10}$/.test(grade)) return null;
  if (!/^[A-Za-z][A-Za-z0-9 '().\/-]{0,39}$/.test(word)) return null;
  if (![r.secondsAgo, r.seconds, r.errors].every(n => Number.isInteger(n) && n >= 0)) return null;
  return [new Date(now - Math.min(r.secondsAgo, 86400) * 1000), studentId, grade, word,
    Math.min(r.seconds, 86400), Math.min(r.errors, 9999)];
}

// 全班同時送也要一批一批寫，才不會互相蓋掉。
function writeRows(rows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet();
    const next = sheet.getLastRow() + 1;
    if (next + rows.length > MAX_ROWS) throw new Error('試算表已滿，請另存舊紀錄');
    // 座號、年級、單字設成純文字，避免被改成數字或日期。
    sheet.getRange(next, 2, rows.length, 3).setNumberFormat('@');
    sheet.getRange(next, 1, rows.length, HEADERS.length).setValues(rows);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function getSheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange('A:A').setNumberFormat('yyyy/mm/dd hh:mm:ss');
  }
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// 用瀏覽器打開部署網址時會看到這行字，代表部署成功。
function doGet() {
  return ContentService.createTextOutput('打字音樂遊戲的紀錄服務正常');
}
