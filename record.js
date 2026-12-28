// 作答紀錄：每完成一個單字記一筆，每 15 秒整批送到老師的 Google 試算表。
// 網址是 Apps Script 部署後給的「網頁應用程式」網址；留空就不送也不存。
const RECORD_URL = 'https://script.google.com/macros/s/AKfycbxjbPaskD9x20L4bID6VU5BxxHhoFgAA-r77U2_AL4TqB8V-Nv6kVZoIo-PSnJNzh9m6Q/exec';

const SEND_INTERVAL = 15000;
const MAX_BATCH = 50;
let pending = [];
let sending = false;

// 每筆紀錄一個編號，重送時不變；試算表靠它認出已經收過的紀錄，不會重複計算。
const newRecordId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2, '0')).join('');

function addRecord(record) {
  if (RECORD_URL) pending.push({ ...record, id: newRecordId(), finishedAt: Date.now() });
}

// 送「幾秒前完成」而不是時刻，由試算表那端換算，避免學生電腦時間不準。
const toBody = records => JSON.stringify(records.map(({ finishedAt, ...rest }) =>
  ({ ...rest, secondsAgo: Math.round((Date.now() - finishedAt) / 1000) })));

async function sendRecords() {
  if (sending || !pending.length) return;
  sending = true;
  const batch = pending.slice(0, MAX_BATCH);
  try {
    // 不設 content-type，瀏覽器會用純文字送出；Apps Script 不接受需要預檢的格式。
    const response = await fetch(RECORD_URL, { method: 'POST', body: toBody(batch), keepalive: true });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error);
    if (result.skipped) console.warn(`有 ${result.skipped} 筆紀錄格式不對，試算表沒有收`);
    pending = pending.filter(record => !batch.includes(record));
    showRecordStatus(true);
  } catch (error) {
    console.warn('作答紀錄送出失敗，稍後重試', error);
    showRecordStatus(false);
  } finally {
    sending = false;
  }
}

// 讀回這個學生以前練過的單字和房間的擺設。座號放在內容裡，不放在網址上。
async function loadProgress(studentId) {
  if (!RECORD_URL) return { words: [], bestStreak: 0, room: null };
  const response = await fetch(RECORD_URL, { method: 'POST', body: JSON.stringify({ progressOf: studentId }) });
  const result = await response.json();
  if (!result.ok) throw new Error(result.error);
  return result;
}

// ---------- 房間 ----------
let roomToSend = null;
let roomSending = false;

// 只記最新的擺設，過一會兒再送；學生連續搬東西時不會每搬一次就送一次。
function queueRoom(studentId, room) {
  if (RECORD_URL) roomToSend = JSON.stringify({ roomOf: studentId, room });
}

async function sendRoom() {
  if (roomSending || !roomToSend) return;
  roomSending = true;
  const body = roomToSend;
  try {
    await sendRecords(); // 新學生要先有作答紀錄，試算表才有地方存房間
    const response = await fetch(RECORD_URL, { method: 'POST', body, keepalive: true });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error);
    if (roomToSend === body) roomToSend = null;
    showRoomStatus(true);
  } catch (error) {
    console.warn('房間沒有存成功，稍後重試', error);
    showRoomStatus(false);
  } finally {
    roomSending = false;
  }
}

if (RECORD_URL) {
  setInterval(sendRecords, SEND_INTERVAL);
  setInterval(sendRoom, SEND_INTERVAL);
  // 關掉網頁前，把還沒送的一次送出；正在送的那一批交給 keepalive 完成。
  window.addEventListener('pagehide', () => {
    const rest = sending ? pending.slice(MAX_BATCH) : pending;
    for (let i = 0; i < rest.length; i += MAX_BATCH) {
      navigator.sendBeacon(RECORD_URL, toBody(rest.slice(i, i + MAX_BATCH)));
    }
    pending = [];
    if (roomToSend) navigator.sendBeacon(RECORD_URL, roomToSend);
  });
}
