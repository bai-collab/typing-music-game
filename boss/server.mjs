// 打大魔王的小服務：只用 Node.js 內建功能。
// 它提供遊戲網頁和老師畫面、計算魔王；瀏覽器用 POST 送資料，服務用一直開著的單向連線（SSE）送回狀態；
// 那條連線不通時，學生畫面改成每秒問一次（/api/poll），收到的訊息格式一樣。
// 兩種模式：--class 全班版（綁老師選的網路位址，學生電腦連得到；打的字照平常存進試算表，只有老師畫面能開始和結束）；
// --class 再加 --auto 是自動試打版：學生電腦打開 /auto 就自己登入和打字；不存成績，也不讀寫班級紀錄。
// 不加參數是一台電腦試玩版（只綁 127.0.0.1，不存成績，學生畫面有試玩設定）。
// 只給自動測試用的環境變數：BOSS_NO_SAVE=1（全班版也清空試算表網址，而且沒指定 BOSS_IP 時只綁 127.0.0.1）、
// BOSS_IP（直接指定網路位址，不詢問）、BOSS_PORT（換成別的連接埠，只開這一個）、BOSS_NO_OPEN=1（不開瀏覽器）、
// BOSS_MATCH_SECONDS（縮短一場時間）、BOSS_TEST_RULES（蓋掉規則數字，要同時有 BOSS_NO_SAVE=1 才算）、BOSS_LEVELS_FILE（等級紀錄改放哪裡）。
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import vm from 'node:vm';
import { randomBytes, randomInt } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as rules from './rules.mjs';
import { createBots } from './bots.mjs';
import { chooseAddress, readRemembered } from './address.mjs';

const BOSS_FOLDER = path.dirname(fileURLToPath(import.meta.url));
const GAME_FOLDER = path.join(BOSS_FOLDER, '..');
const LEVELS_FILE = path.join(BOSS_FOLDER, 'levels.local.json'); // 只記班級、開到第幾級和上次選的設定，不記學生
const ADDRESS_FILE = path.join(BOSS_FOLDER, 'address.local.json'); // 老師選過的網路位址
const LOCAL = '127.0.0.1';
const PORT = 8620;
const SPARE_PORT = 8612; // 全班版同時開兩個，教室的防火牆可能只放行其中一個
const MAX_BODY = 2048;
const MAX_CONNECTIONS = 300; // 每個連接埠
const MAX_STREAMS = 100;
const MAX_TEACHER_STREAMS = 4;
const CONN = /^[a-z]{16}$/; // 服務發的連線編號；假同學的編號不符合，外面沒辦法冒用
const TICK_MS = 100;
const SCORES_GO = '成績會存到 record.js 裡填的那一份試算表。第一次用請先換成你自己的網址，做法看 README.md「一起打大魔王」。';
const STATE_MS = 250;        // 就算沒事也定期送一次狀態：魔王血量跟得上，畫面也知道連線還在
const SWITCH_MS = 1500;      // SSE 斷掉後等這麼久，讓學生畫面來得及改成每秒問一次，不誤判離線
const POLL_GONE_MS = 5000;   // 每秒問一次的電腦，這麼久沒來問就算斷線
const STREAM_GONE_MS = 10000; // SSE 看起來開著，但這麼久沒收到那台電腦的任何請求，就當作不在了（例如直接關電源）
const MAX_DELAY = 60000;

// 只提供這些檔案，其他一律 404。
const SPRITE_FILES = ['sprites.js', ...['animals', 'people', 'food', 'things', 'wear-body', 'places', 'numbers-colors', 'time', 'battle'].map(name => `sprites/${name}.js`)];
const FILES = [
  'index.html', 'style.css', 'room.css', 'words.js', 'record.js', ...SPRITE_FILES,
  'sprite-view.js', 'effects.js', 'battle.js', 'album.js', 'room.js', 'room-panel.js', 'handwriting.js', 'hand-pad.js', 'game.js',
  'boss/raid.js', 'boss/client.js', 'boss/boss.css', 'boss/teacher.html', 'boss/teacher.js', 'boss/teacher.css',
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const AUTO_FILE = 'boss/auto.js'; // 只有自動試打版才有
const AUTO_CLASS = '301', AUTO_HOLD_MS = 15000; // 自動試打的座號從 30101 開始；發出的座號替那台電腦留幾毫秒
const TEACHER_PAGE = '/boss/teacher.html'; // 只從 /teacher 給

// 每個 POST 只收剛好這些欄位，型別也要對。老師的動作全部在 /api/teacher/ 底下。
const API = {
  '/api/join': { seat: 'string', token: 'string', grade: 'string' },
  '/api/auto': { token: 'string' }, // 自動試打版的學生畫面來要一個座號
  '/api/grade': { conn: 'string', grade: 'string' },
  '/api/leave': { conn: 'string' },
  '/api/poll': { conn: 'string', delay: 'number', state: 'boolean' }, // delay：上一次來回幾毫秒，-1 是還沒量到；state：要不要順便拿狀態
  '/api/badges': { conn: 'string', attack: 'number', hearts: 'number', shield: 'number' },
  '/api/report': { conn: 'string', round: 'number', seq: 'number', correct: 'number', wrong: 'number', recent: 'string', words: 'number', missed: 'number', streak: 'number', done: 'array' },
  '/api/shield': { conn: 'string', round: 'number', area: 'number' },
  '/api/teacher/start': { round: 'number', bots: 'number', speed: 'string', level: 'number', scale: 'string', style: 'string', tension: 'string' },
  '/api/teacher/pick': { style: 'string', tension: 'string' }, // 還沒開打時老師改下拉選單，學生的等待畫面跟著寫對
  '/api/teacher/end': { round: 'number' },
  '/api/teacher/again': { round: 'number' },
  '/api/teacher/aimme': { conn: 'string', round: 'number' }, // 只有試玩版能用
};

// ---------- 讀遊戲檔案 ----------
const once = (text, pattern, what) => {
  const found = text.split(pattern).length - 1;
  if (found !== 1) throw new Error(`${what}應該剛好一處，實際找到 ${found} 處，為了安全不啟動。`);
};

// 把試算表網址清空；原程式看到空字串就不讀也不存。
export function blankRecordUrl(source) {
  const lines = source.match(/^const RECORD_URL = '[^'\n]*';/gm) ?? [];
  if (lines.length !== 1) throw new Error(`record.js 的試算表網址應該剛好一行，實際找到 ${lines.length} 行，為了安全不啟動。`);
  const blanked = source.replace(lines[0], () => "const RECORD_URL = '';");
  if (/script\.google/.test(blanked)) throw new Error('record.js 清掉網址後仍有試算表網址，為了安全不啟動。');
  return blanked;
}

// 公開網頁不變，只有服務送出去的首頁才加上大魔王的程式。
export function addBoss(html, mode = 'trial') {
  const gameTag = '<script src="game.js"></script>';
  once(html, '</head>', '首頁的 </head> ');
  once(html, gameTag, '首頁載入 game.js 的那一行');
  return html
    .replace('</head>', () => `  <meta name="boss-mode" content="${mode}">\n  <link href="boss/boss.css" rel="stylesheet">\n</head>`)
    .replace(gameTag, () => `<script src="boss/raid.js"></script>\n  <script src="boss/client.js"></script>\n  ${gameTag}`);
}

function loadFiles(folder, mode, save, auto) {
  return new Map((auto ? [...FILES, AUTO_FILE] : FILES).map(name => {
    let text = fs.readFileSync(path.join(folder, name), 'utf8');
    if (name === 'record.js' && !save) text = blankRecordUrl(text);
    if (name === 'index.html') text = addBoss(text, mode);
    return [`/${name}`, { body: text, type: TYPES[path.extname(name)] }];
  }));
}

// 單字表的格式和 game.js 相同；pic 表示這個字有圖（黑霧只挑有圖的字）。
export function loadWords(folder) {
  const read = name => fs.readFileSync(path.join(folder, name), 'utf8');
  const { words: lists, pictures } = vm.runInNewContext(
    `${read('words.js')}\n${SPRITE_FILES.map(read).join('\n')}\n;({ words: WORD_LISTS, pictures: Object.keys(SPRITES) })`);
  const pictured = new Set(pictures);
  return Object.entries(lists).flatMap(([grade, text]) => text.trim().split('\n').map(line => {
    const word = line.trim().split('|')[0];
    return { grade, word, target: word.split('(')[0].trim(), pic: pictured.has(word) };
  }));
}

// ---------- 各班打到第幾級、上次選了什麼 ----------
// 一班一筆：{ unlocked 開到第幾級, style, tension, scale, level 上次選的等級 }。舊格式只有一個數字（開到第幾級）。
const SCALE_NAMES = Object.keys(rules.RULES.HP_SCALES);
// 三段版的代號換成倍率最接近的新選項。
const OLD_SCALES = { less: 0.6, more: 1.5 };
const nearestScale = times => SCALE_NAMES.reduce((best, key) => (Math.abs(rules.RULES.HP_SCALES[key] - times) < Math.abs(rules.RULES.HP_SCALES[best] - times) ? key : best));
function readRecord(value, max) {
  const level = n => Number.isInteger(n) && n >= 1 && n <= max;
  if (level(value)) return { unlocked: value };
  if (!value || typeof value !== 'object' || !level(value.unlocked)) throw new Error('內容不對');
  if (value.style === undefined) return { unlocked: value.unlocked };
  const { unlocked, style, tension } = value;
  const scale = Object.hasOwn(OLD_SCALES, value.scale) ? nearestScale(OLD_SCALES[value.scale]) : value.scale;
  if (!Object.hasOwn(rules.STYLES, style) || !Object.hasOwn(rules.TENSIONS, tension) || !SCALE_NAMES.includes(scale) ||
      !level(value.level) || value.level > unlocked) throw new Error('內容不對');
  return { unlocked, style, tension, scale, level: value.level };
}

function createLevels(file, max) {
  const classes = new Map();
  let writable = Boolean(file), note = '';
  if (file && fs.existsSync(file)) {
    try {
      for (const [code, value] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) {
        if (!/^\d{3}$/.test(code)) throw new Error('內容不對');
        classes.set(code, readRecord(value, max));
      }
    } catch {
      // 讀不懂就不要蓋掉原本的檔案。
      classes.clear();
      writable = false;
      note = '班級紀錄讀不出來，這次從第 1 級和預設設定開始，也不會寫進紀錄。';
    }
  }
  const write = () => {
    if (!writable) return;
    try {
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(Object.fromEntries(classes)));
      fs.renameSync(`${file}.tmp`, file);
      note = '';
    } catch {
      note = '等級和設定沒有記下來（寫檔失敗）。這一場照常，下次重開後要重新選、重打這一級。';
    }
  };
  const unlocked = code => classes.get(code)?.unlocked ?? 1;
  return {
    unlocked,
    saved(code) {
      const record = classes.get(code);
      if (!record?.style) return null;
      const { style, tension, scale, level } = record;
      return { style, tension, scale, level };
    },
    note: () => note,
    // 只會往上開，重送不會多升。開到新的一級時，下次預設就選新的那一級。
    reach(code, level) {
      if (!code || level <= unlocked(code)) return;
      const record = classes.get(code);
      classes.set(code, record?.style ? { ...record, unlocked: level, level } : { unlocked: level });
      write();
    },
    remember(code, { style, tension, scale, level }) {
      if (!code) return;
      classes.set(code, { unlocked: unlocked(code), style, tension, scale, level: Math.min(level, unlocked(code)) });
      write();
    },
  };
}

// Windows 有時容許兩個程式同時綁同一個埠，所以先試連一次，確認沒人在用。
const portBusy = (port, host) => new Promise(resolve => {
  const socket = net.connect({ port, host });
  const end = busy => { socket.destroy(); resolve(busy); };
  socket.setTimeout(1000, () => end(false));
  socket.once('connect', () => end(true)).once('error', () => end(false));
});

const fail = (status, message) => Object.assign(new Error(message), { status });

async function readBody(req, shape) {
  if (!/^application\/json(;|$)/i.test(req.headers['content-type'] ?? '')) throw fail(415, '格式不對');
  if (Number(req.headers['content-length']) > MAX_BODY) throw fail(413, '內容太大');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw fail(413, '內容太大');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400, '格式不對'); }
  const keys = Object.keys(shape);
  const typed = key => (shape[key] === 'array' ? Array.isArray(body[key]) : typeof body[key] === shape[key]);
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== keys.length ||
      !keys.every(key => Object.hasOwn(body, key) && typed(key))) throw fail(400, '格式不對');
  return body;
}

// 老師的畫面和動作只能在教師電腦上用：從這台電腦連自己時，來源位址和服務綁的位址一定相同；別台電腦不會相同。
const fromThisComputer = req => Boolean(req.socket.remoteAddress) && req.socket.remoteAddress === req.socket.localAddress;

// ---------- 服務 ----------
export async function createBossServer({
  address = LOCAL, port = PORT, ports = [port], folder = GAME_FOLDER, mode = 'trial', save = false, auto = false, levelsFile = '', matchSeconds, rules: overrides = {},
  random = Math.random, now = () => performance.now(),
} = {}) {
  if (auto && (save || levelsFile)) throw new Error('自動試打不能存成績，也不能動班級紀錄。');
  const keepsLevels = mode === 'class' && !auto; // 只有全班版記班級紀錄
  const files = loadFiles(folder, mode, save, auto);
  const home = files.get('/index.html');
  if (auto) once(home.body, '</body>', '首頁的 </body> ');
  const autoPage = { ...home, body: home.body.replace('</body>', () => `<script src="${AUTO_FILE}"></script>\n</body>`) };
  const keepsScores = !/^const RECORD_URL = '';/m.test(files.get('/record.js').body); // 老師把網址留空就不存
  // 第一場的場次編號每次啟動都不同，舊畫面的累計數就不會算進新的場次。
  const game = rules.createGame(loadWords(folder), { ...overrides, ...(matchSeconds ? { MATCH_SECONDS: matchSeconds } : {}) },
    { firstRound: randomInt(1, 2 ** 40) });
  const levels = createLevels(levelsFile, game.rules.MAX_LEVEL);
  const list = table => Object.entries(table).map(([key, { name, note }]) => ({ key, name, note }));
  const settingChoices = { style: list(rules.STYLES), tension: list(rules.TENSIONS) };
  const unlocked = code => (keepsLevels ? levels.unlocked(code) : game.rules.MAX_LEVEL);
  const held = new Map(); // 自動試打：座號 → { token, at }，剛發出去、還沒進場的座號
  const bots = createBots(random);
  // 學生的連線編號 → { res：SSE 回應，沒有就是 null；heardAt：上次收到請求；goneAt：沒有 SSE 時，過了這時候算斷線；
  // polling：是不是每秒問一次；delay：來回幾毫秒 }
  const links = new Map();
  const replaced = new Set();  // 已經被接手的舊編號
  const busyPorts = [];
  const teachers = new Set();  // 老師畫面的 SSE 回應
  let sentStamp = 0, sentAt = 0, savedRound = 0, serial = 0, hosts = [], urls = [];

  const send = (res, data) => {
    if (res.destroyed || res.writableEnded) return;
    if (res.writableLength > 65536) return res.destroy(); // 對方一直不收，就放掉
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const teacherState = time => {
    const view = rules.teacherView(game, time);
    const players = view.players.map(player => {
      const link = !player.bot && player.online && links.get(game.players.get(player.seat).conn);
      return link ? { ...player, polling: link.polling, delay: link.delay } : player;
    });
    return {
      ...view, players, mode, auto, save: keepsScores, urls: auto ? urls.map(url => `${url}auto`) : urls, busyPorts, unlocked: unlocked(view.classCode),
      levelNote: levels.note(), maxLevel: game.rules.MAX_LEVEL, botsMax: game.rules.BOTS_MAX,
      botsDefault: mode === 'class' ? 0 : game.rules.BOTS_DEFAULT,
      // 全班同一班時帶出那一班上次選的；混班或沒有真人用預設。
      memory: { code: rules.soleClass(game), saved: keepsLevels ? levels.saved(rules.soleClass(game)) : null },
      choices: settingChoices, defaults: { style: rules.DEFAULT_STYLE, tension: rules.DEFAULT_TENSION, scale: 'normal' },
    };
  };

  function broadcast() {
    // 打贏了就記下這一班開到下一級；試玩版不記。
    if (game.phase === 'over' && savedRound !== game.round) {
      savedRound = game.round;
      if (keepsLevels && game.result.levelUp) levels.reach(game.classCode, game.result.levelUp);
    }
    sentStamp = game.stamp;
    sentAt = now();
    // n 越大越新；兩種連線同時送來時，學生畫面靠它丟掉舊的。
    const n = ++serial;
    for (const [conn, { res }] of links) {
      const state = res && rules.view(game, conn, sentAt);
      if (state) send(res, { n, state });
    }
    if (teachers.size) {
      const state = teacherState(sentAt);
      for (const res of teachers) send(res, { state });
    }
  }

  const eventStream = (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    req.socket.setNoDelay(true);
  };

  const known = conn => CONN.test(conn) && Boolean(rules.playerByConn(game, conn));
  // 認不得的編號通常是服務重開過，請學生畫面重新進場；被接手的舊編號要另外說，不然兩個分頁會一直互搶。
  const stranger = conn => (replaced.has(conn) ? { gone: true } : { unknown: true });

  // 收到這台電腦的請求。
  function heard(conn, time) {
    if (!links.has(conn)) links.set(conn, { res: null, heardAt: time, goneAt: 0, polling: false, delay: -1 });
    const link = links.get(conn);
    link.heardAt = time;
    return link;
  }

  function openEvents(req, res, conn) {
    eventStream(req, res);
    if (!known(conn)) return res.end(`retry: 2000\ndata: ${JSON.stringify(stranger(conn))}\n\n`);
    if (!links.get(conn)?.res && [...links.values()].filter(link => link.res).length >= MAX_STREAMS) return res.destroy();
    const link = heard(conn, now());
    link.res?.end();
    link.res = res;
    res.once('close', () => {
      if (link.res !== res) return; // 已經被新的連線換掉
      link.res = null;
      link.goneAt = Math.max(link.goneAt, now() + SWITCH_MS);
    });
    rules.setOnline(game, conn, true, now());
    broadcast();
  }

  // 量延遲，順便讓服務知道這台電腦還在；state 是 true 就是備用連線，回答和 SSE 一樣的訊息。
  function poll({ conn, delay, state }, time) {
    if (!Number.isInteger(delay) || delay < -1 || delay > MAX_DELAY) throw fail(400, '格式不對');
    if (!known(conn)) return stranger(conn);
    const link = links.get(conn);
    if (!state) {
      if (link) Object.assign(heard(conn, time), { delay, polling: false });
      return {};
    }
    Object.assign(heard(conn, time), { delay, polling: true, goneAt: time + POLL_GONE_MS });
    rules.setOnline(game, conn, true, time);
    return { n: ++serial, state: rules.view(game, conn, time) };
  }

  // 沒有 SSE、也沒有來問的電腦算斷線。
  function checkLinks(time) {
    for (const [conn, link] of links) {
      if (link.res) {
        if (time - link.heardAt > STREAM_GONE_MS) link.res.destroy();
      } else if (time > link.goneAt) {
        links.delete(conn);
        rules.setOnline(game, conn, false, time);
      }
    }
  }

  function openTeacherEvents(req, res) {
    if (teachers.size >= MAX_TEACHER_STREAMS) teachers.values().next().value.destroy();
    eventStream(req, res);
    teachers.add(res);
    res.once('close', () => teachers.delete(res));
    send(res, { state: teacherState(now()) });
  }

  // 老師的動作。連按兩次靠場次編號只算一次。
  function teacherAct(action, body, time) {
    if (action === 'start') {
      if (mode === 'class' && body.level > unlocked(rules.classCodeOf(game))) return { ok: false, reason: 'level' };
      const code = rules.soleClass(game); // 開打後假同學會補進來，先記下是哪一班
      const ok = rules.start(game, body, time);
      if (ok && keepsLevels) levels.remember(code, body); // 只有真的開打那一次才記；重送的開始不算
      return { ok };
    }
    if (action === 'pick') return { ok: rules.preset(game, body) };
    if (action === 'end') return { ok: rules.end(game, body, time) };
    if (action === 'again') return { ok: rules.again(game, body, time) };
    if (mode !== 'trial') throw fail(403, '全班版不能指定瞄準誰');
    rules.aimMe(game, body);
    return { ok: true };
  }

  // 自動試打：發一個沒人用的座號，並替這台保留一下。同一台再來要，拿到同一個。
  function autoSeat(token, time) {
    const players = [...game.players.values()], most = game.rules.MAX_PLAYERS;
    const own = player => !player.bot && player.token === token;
    const gone = player => !player.bot && !player.online && time - player.offlineAt >= game.rules.TAKEOVER_SECONDS * 1000;
    const others = new Set([...held].filter(([, hold]) => hold.token !== token && time - hold.at < AUTO_HOLD_MS).map(([seat]) => seat));
    // 佔名額的座號：在場的人，加上剛發給別台的。離開的人等待時會被收掉，對戰中還佔著（和 rules.join 一樣）。
    const counted = new Set([...players.filter(player => game.phase === 'playing' || !gone(player)).map(player => player.seat), ...others]);
    const usable = seat => {
      const player = game.players.get(seat);
      return !others.has(seat) && (!player || own(player) || gone(player)) && (counted.has(seat) || counted.size < most);
    };
    const seat = [
      ...players.filter(own).map(player => player.seat),
      ...[...held].filter(([, hold]) => hold.token === token).map(([before]) => before),
      ...Array.from({ length: most }, (_, i) => `${AUTO_CLASS}${String(i + 1).padStart(2, '0')}`),
    ].find(usable);
    if (!seat) return { ok: false, reason: 'full' };
    for (const [old, hold] of held) if (hold.token === token) held.delete(old); // 一台只留一個
    held.set(seat, { token, at: time });
    return { ok: true, seat };
  }

  // 回傳要回給瀏覽器的內容。
  function act(pathname, body) {
    const time = now();
    if (pathname === '/api/poll') return poll(body, time);
    if (pathname.startsWith('/api/teacher/')) return teacherAct(pathname.slice('/api/teacher/'.length), body, time);
    if (pathname === '/api/auto') {
      if (!/^[a-z0-9]{8,40}$/.test(body.token)) throw fail(400, '格式不對');
      return autoSeat(body.token, time);
    }
    if (pathname === '/api/join') {
      // 座號只能是五碼；多帶生日會整筆拒收，而且不把收到的內容寫出來。
      if (!/^\d{5}$/.test(body.seat) || !/^[a-z0-9]{8,40}$/.test(body.token)) throw fail(400, '格式不對');
      const conn = Array.from(randomBytes(16), byte => String.fromCharCode(97 + byte % 26)).join(''); // 只用字母
      const result = rules.join(game, { ...body, conn }, time);
      if (!result.ok) {
        if (result.reason === 'format') throw fail(400, '格式不對');
        return result;
      }
      if (result.replaced) {
        const old = links.get(result.replaced)?.res;
        links.delete(result.replaced);
        replaced.add(result.replaced);
        if (replaced.size > 500) replaced.delete(replaced.values().next().value);
        if (old) {
          send(old, { gone: true });
          old.end();
        }
      }
      const { SWITCH_BUFFER_MS, RECONNECT_SECONDS, GIVE_UP_SECONDS, REPORT_MS, GRACE_SECONDS, RECENT_LETTERS, DONE_KEPT,
        FOG_SHOW_SECONDS, FOG_STUCK_SECONDS, SHIELD_KEY, BOTS_DEFAULT, BOTS_MAX, MAX_LEVEL } = game.rules;
      return { ok: true, conn, n: ++serial, state: rules.view(game, conn, time),
        config: { SWITCH_BUFFER_MS, RECONNECT_SECONDS, GIVE_UP_SECONDS, REPORT_MS, GRACE_SECONDS, RECENT_LETTERS, DONE_KEPT,
          FOG_SHOW_SECONDS, FOG_STUCK_SECONDS, SHIELD_KEY, BOTS_DEFAULT, BOTS_MAX, MAX_LEVEL,
          choices: mode === 'trial' ? settingChoices : null } };
    }
    if (!known(body.conn)) return { ok: false, reason: 'unknown', ...stranger(body.conn) };
    if (links.has(body.conn)) heard(body.conn, time);
    if (pathname === '/api/report') {
      const result = rules.report(game, body, time, random);
      if (result.reason === 'format') throw fail(400, '格式不對');
      return result;
    }
    if (pathname === '/api/grade') rules.setGrade(game, body.conn, body.grade);
    if (pathname === '/api/badges' && !rules.setBadges(game, body)) throw fail(400, '格式不對');
    if (pathname === '/api/shield') return { ok: rules.shield(game, body, time) };
    if (pathname === '/api/leave') {
      rules.leave(game, body.conn, time);
      links.get(body.conn)?.res?.end();
      links.delete(body.conn);
    }
    return { ok: true };
  }

  const json = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  const sendFile = (res, file) => {
    res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store' });
    res.end(file.body);
  };

  async function handle(req, res) {
    if (!hosts.includes(req.headers.host)) throw fail(403, '請用老師畫面上的網址');
    const { origin } = req.headers;
    if (origin !== undefined && origin !== `http://${req.headers.host}`) throw fail(403, '不接受這個來源');
    let url;
    try { url = new URL(req.url, 'http://boss.invalid'); } catch { throw fail(400, '網址格式不對'); }
    const { pathname } = url;
    // 老師的畫面和動作集中在這裡檢查。
    if ((pathname === '/teacher' || pathname.startsWith('/api/teacher/')) && !fromThisComputer(req)) throw fail(403, '老師畫面只能在教師電腦上打開');
    if (!auto && (pathname === '/auto' || pathname === '/api/auto')) throw fail(404, '沒有這個頁面');
    if (Object.hasOwn(API, pathname)) {
      if (req.method !== 'POST') throw fail(405, '方法不對');
      const result = act(pathname, await readBody(req, API[pathname]));
      json(res, 200, result);
      if (game.stamp !== sentStamp) broadcast();
      return;
    }
    if (req.method !== 'GET') throw fail(405, '方法不對');
    if (pathname === '/api/events') return openEvents(req, res, url.searchParams.get('conn') ?? '');
    if (pathname === '/api/teacher/events') return openTeacherEvents(req, res);
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    if (pathname === '/auto') return sendFile(res, autoPage);
    if (pathname === '/teacher') return sendFile(res, files.get(TEACHER_PAGE));
    const file = pathname !== TEACHER_PAGE && files.get(pathname === '/' ? '/index.html' : pathname);
    if (!file) throw fail(404, '沒有這個頁面');
    sendFile(res, file);
  }

  const listener = (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.on('error', () => {});
    handle(req, res).catch(error => {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (!req.complete) res.setHeader('Connection', 'close'); // 沒讀完的內容不再讀
      json(res, error.status ?? 500, { error: error.status ? error.message : '處理失敗' });
    });
  };

  // 每個連接埠各開一個，共用同一場遊戲。被佔用的跳過，全部被佔用才算失敗；不去動別人的程式。
  const servers = [];
  for (const wanted of ports) {
    const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, listener);
    server.maxConnections = MAX_CONNECTIONS;
    server.on('clientError', (error, socket) => socket.destroy());
    const problem = wanted && await portBusy(wanted, address) ? 'EADDRINUSE' : await new Promise(resolve => {
      server.once('error', error => resolve(error.code));
      server.listen(wanted, address, () => resolve(''));
    });
    if (!problem) servers.push(server);
    else if (['EADDRINUSE', 'EACCES'].includes(problem)) busyPorts.push(wanted); // EACCES：Windows 把這個埠保留起來了
    else {
      for (const opened of servers) opened.close();
      throw new Error(`開不了網路位址 ${address}（${problem}）。`);
    }
    server.on('error', () => {});
  }
  if (!servers.length) throw Object.assign(new Error(`連接埠 ${ports.join(' 和 ')} 已經被別的程式用了。`), { code: 'EADDRINUSE' });
  const bound = servers.map(server => server.address().port);
  hosts = bound.flatMap(number => [`${address}:${number}`, ...(address === LOCAL ? [`localhost:${number}`] : [])]);
  urls = bound.map(number => `http://${address}:${number}/`);

  const timer = setInterval(() => {
    const time = now();
    checkLinks(time);
    rules.tick(game, time, random);
    bots.step(game, time);
    if (game.stamp !== sentStamp || time - sentAt >= STATE_MS) broadcast();
  }, TICK_MS);

  return {
    port: bound[0],
    url: urls[0],
    urls,
    busyPorts,
    keepsScores,
    game,
    async close() {
      clearInterval(timer);
      for (const server of servers) {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
      }
    },
  };
}

// ---------- 啟動 ----------
// 在這個視窗問老師一句話；視窗不能輸入（例如自動測試）時是 null。
const asker = () => (!process.stdin.isTTY ? null : async question => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise(resolve => {
      rl.once('close', () => resolve(null));
      rl.question(question).then(resolve, () => resolve(null));
    });
  } finally { rl.close(); }
});

async function classAddress(wanted) {
  const chosen = await chooseAddress({ interfaces: os.networkInterfaces(), remembered: readRemembered(ADDRESS_FILE), wanted, ask: asker(), log: console.log });
  if (chosen.remember) {
    try { fs.writeFileSync(ADDRESS_FILE, JSON.stringify({ address: chosen.address, name: chosen.name })); }
    catch { console.log('位址沒辦法記下來，下次會再問一次，不影響這次。'); }
  }
  return chosen;
}

// 視窗只在啟動時印一次：Windows 上用滑鼠點選視窗文字會讓輸出暫停，之後不再印就不會卡住服務。
async function main() {
  const { BOSS_IP, BOSS_PORT, BOSS_NO_OPEN, BOSS_NO_SAVE, BOSS_MATCH_SECONDS, BOSS_TEST_RULES, BOSS_LEVELS_FILE } = process.env;
  const mode = process.argv.includes('--class') ? 'class' : 'trial';
  const auto = mode === 'class' && process.argv.includes('--auto');
  const testing = BOSS_NO_SAVE === '1';
  let boss, address = LOCAL;
  if (mode === 'class' && (!testing || BOSS_IP)) {
    const chosen = await classAddress(BOSS_IP);
    if (chosen.error) {
      console.log(chosen.error);
      process.exitCode = 1;
      return;
    }
    address = chosen.address;
  }
  try {
    const start = ports => createBossServer({
      address,
      ports,
      mode,
      auto,
      save: mode === 'class' && !testing && !auto,
      levelsFile: auto ? '' : BOSS_LEVELS_FILE || (mode === 'class' && !testing ? LEVELS_FILE : ''),
      matchSeconds: Number(BOSS_MATCH_SECONDS) || undefined,
      rules: testing && BOSS_TEST_RULES ? JSON.parse(BOSS_TEST_RULES) : {},
    });
    if (BOSS_PORT) boss = await start([Number(BOSS_PORT)]);
    else if (mode === 'class') boss = await start([PORT, SPARE_PORT]);
    // 試玩版只用一個連接埠；被佔用才換備用的。
    else boss = await start([PORT]).catch(error => error.code === 'EADDRINUSE' ? start([SPARE_PORT]) : Promise.reject(error));
  } catch (error) {
    console.log(error.code === 'EADDRINUSE' ? `${error.message}請先關掉它（可能是另一個大魔王視窗，或別的教學程式），再雙擊一次。` : `沒有啟動：${error.message}`);
    process.exitCode = 1;
    return;
  }
  const open = mode === 'class' ? `${boss.url}teacher` : boss.url;
  const [first, second] = boss.urls;
  console.log(mode === 'class'
    ? [`打大魔王（${auto ? '自動試打版，不存成績' : `全班版${testing ? '，測試中不存成績' : ''}`}）`, '',
      `老師畫面：${open} （瀏覽器會自己打開，只能在這台電腦上看）`, '',
      `${auto ? '每台學生電腦打開（會自己登入、自己打字）' : '學生打開'}：${first}${auto ? 'auto' : ''}`,
      ...(second ? [`打不開再試第二個：${second}${auto ? 'auto' : ''}`] : []),
      ...(auto ? ['', `想自己打的那一台，改開：${first}`] : []),
      ...(testing || auto ? [] : ['', boss.keepsScores ? SCORES_GO : 'record.js 裡沒有填試算表網址，這次不存成績。']),
      ...boss.busyPorts.map(number => `連接埠 ${number} 被別的程式用著，這次少一個網址。`),
      ...(address === LOCAL ? ['（測試中，只有這台電腦連得到）'] : ['', 'Windows 如果跳出防火牆視窗，請按「允許」。']),
      '', '關掉這個視窗就停止。'].join('\n')
    : `打大魔王（試玩版，不存成績）\n\n請用瀏覽器打開：${boss.url}\n（只有這台電腦連得到）\n\n關掉這個視窗就停止。`);
  if (!BOSS_NO_OPEN && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '""', open], { stdio: 'ignore', windowsVerbatimArguments: true }).on('error', () => {});
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) await main();
