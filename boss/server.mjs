// 打大魔王的小服務：只用 Node.js 內建功能，只綁 127.0.0.1（第一階段只有這台電腦連得到）。
// 它提供遊戲網頁、計算魔王；學生用 POST 送資料，服務用一直開著的單向連線（SSE）送回狀態。
// 試玩版不存成績：送出的 record.js 把試算表網址清成空字串。
// 只給自動測試用的環境變數：BOSS_PORT（換連接埠）、BOSS_NO_OPEN=1（不開瀏覽器）、BOSS_MATCH_SECONDS（縮短一場時間）。
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as rules from './rules.mjs';
import { createBots } from './bots.mjs';

const GAME_FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = '127.0.0.1';
const PORT = 8620;
const MAX_BODY = 2048;
const MAX_STREAMS = 100;
const CONN = /^[a-z]{16}$/; // 服務發的連線編號；假同學的編號不符合，外面沒辦法冒用
const TICK_MS = 100;
const STATE_MS = 500; // 就算沒事也定期送一次狀態，讓學生畫面知道連線還在

// 只提供這些檔案，其他一律 404。
const FILES = [
  'index.html', 'style.css', 'room.css', 'words.js', 'record.js', 'sprites.js',
  ...['animals', 'people', 'food', 'things', 'wear-body', 'places', 'numbers-colors', 'time', 'battle'].map(name => `sprites/${name}.js`),
  'sprite-view.js', 'effects.js', 'battle.js', 'album.js', 'room.js', 'room-panel.js', 'game.js', 'boss/client.js', 'boss/boss.css',
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

// 每個 POST 只收剛好這些欄位，型別也要對。
const API = {
  '/api/join': { seat: 'string', token: 'string', grade: 'string' },
  '/api/grade': { conn: 'string', grade: 'string' },
  '/api/leave': { conn: 'string' },
  '/api/start': { conn: 'string', round: 'number', bots: 'number', speed: 'string' },
  '/api/report': { conn: 'string', round: 'number', seq: 'number', correct: 'number', wrong: 'number', recent: 'string', done: 'number', took: 'number' },
  '/api/aimme': { conn: 'string', round: 'number' },
  '/api/again': { conn: 'string', round: 'number' },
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
export function addBoss(html) {
  const gameTag = '<script src="game.js"></script>';
  once(html, '</head>', '首頁的 </head> ');
  once(html, gameTag, '首頁載入 game.js 的那一行');
  return html
    .replace('</head>', () => '  <link href="boss/boss.css" rel="stylesheet">\n</head>')
    .replace(gameTag, () => `<script src="boss/client.js"></script>\n  ${gameTag}`);
}

function loadFiles(folder) {
  return new Map(FILES.map(name => {
    let text = fs.readFileSync(path.join(folder, name), 'utf8');
    if (name === 'record.js') text = blankRecordUrl(text);
    if (name === 'index.html') text = addBoss(text);
    return [`/${name}`, { body: text, type: TYPES[path.extname(name)] }];
  }));
}

// 單字表的格式和 game.js 相同。
function loadWords(folder) {
  const lists = vm.runInNewContext(`${fs.readFileSync(path.join(folder, 'words.js'), 'utf8')}\n;WORD_LISTS`);
  return Object.entries(lists).flatMap(([grade, text]) => text.trim().split('\n').map(line => {
    const word = line.trim().split('|')[0];
    return { grade, word, target: word.split('(')[0].trim() };
  }));
}

// Windows 有時容許兩個程式同時綁同一個埠，所以先試連一次，確認沒人在用。
const portBusy = port => new Promise(resolve => {
  const socket = net.connect({ port, host: HOST });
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
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== keys.length ||
      !keys.every(key => Object.hasOwn(body, key) && typeof body[key] === shape[key])) throw fail(400, '格式不對');
  return body;
}

// ---------- 服務 ----------
export async function createBossServer({ port = PORT, folder = GAME_FOLDER, matchSeconds, random = Math.random, now = () => performance.now() } = {}) {
  const files = loadFiles(folder);
  const game = rules.createGame(loadWords(folder), matchSeconds ? { MATCH_SECONDS: matchSeconds } : {});
  const bots = createBots(random);
  const streams = new Map(); // 連線編號 → SSE 回應
  let sentStamp = 0, sentAt = 0, hosts = [];

  const send = (res, data) => {
    if (res.destroyed || res.writableEnded) return;
    if (res.writableLength > 65536) return res.destroy(); // 對方一直不收，就放掉
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  function broadcast() {
    sentStamp = game.stamp;
    sentAt = now();
    for (const [conn, res] of streams) {
      const state = rules.view(game, conn, sentAt);
      if (state) send(res, { state });
    }
  }

  function openEvents(req, res, conn) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    // 認不得的編號通常是服務重開過，請學生畫面重新進場。
    if (!CONN.test(conn) || !rules.playerByConn(game, conn)) return res.end(`retry: 2000\ndata: ${JSON.stringify({ unknown: true })}\n\n`);
    if (streams.size >= MAX_STREAMS && !streams.has(conn)) return res.destroy();
    streams.get(conn)?.end();
    streams.set(conn, res);
    req.socket.setNoDelay(true);
    res.once('close', () => {
      if (streams.get(conn) !== res) return; // 已經被新的連線換掉
      streams.delete(conn);
      rules.setOnline(game, conn, false, now());
    });
    rules.setOnline(game, conn, true, now());
    broadcast();
  }

  // 回傳要回給學生的內容。
  function act(pathname, body) {
    const time = now();
    if (pathname === '/api/join') {
      // 座號只能是五碼；多帶生日會整筆拒收，而且不把收到的內容寫出來。
      if (!/^\d{5}$/.test(body.seat) || !/^[a-z0-9]{8,40}$/.test(body.token)) throw fail(400, '格式不對');
      const conn = Array.from(randomBytes(16), byte => String.fromCharCode(97 + byte % 26)).join(''); // 只用字母
      const result = rules.join(game, { ...body, conn }, time);
      if (!result.ok) {
        if (result.reason === 'format') throw fail(400, '格式不對');
        return result;
      }
      const old = streams.get(result.replaced);
      if (old) {
        streams.delete(result.replaced);
        send(old, { gone: true });
        old.end();
      }
      const { SWITCH_BUFFER_MS, RECONNECT_SECONDS, GIVE_UP_SECONDS, REPORT_MS, GRACE_SECONDS, RECENT_LETTERS, BOTS_DEFAULT, BOTS_MAX } = game.rules;
      return { ok: true, conn, state: rules.view(game, conn, time),
        config: { SWITCH_BUFFER_MS, RECONNECT_SECONDS, GIVE_UP_SECONDS, REPORT_MS, GRACE_SECONDS, RECENT_LETTERS, BOTS_DEFAULT, BOTS_MAX } };
    }
    if (!CONN.test(body.conn)) return { ok: false, reason: 'unknown' };
    if (pathname === '/api/report') {
      const result = rules.report(game, body, time, random);
      if (result.reason === 'format') throw fail(400, '格式不對');
      return result;
    }
    if (!rules.playerByConn(game, body.conn)) return { ok: false, reason: 'unknown' };
    if (pathname === '/api/grade') rules.setGrade(game, body.conn, body.grade);
    if (pathname === '/api/start') rules.start(game, body, time);
    if (pathname === '/api/again') rules.again(game, body, time);
    if (pathname === '/api/aimme') rules.aimMe(game, body);
    if (pathname === '/api/leave') {
      rules.leave(game, body.conn, time);
      streams.get(body.conn)?.end();
      streams.delete(body.conn);
    }
    return { ok: true };
  }

  const json = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  async function handle(req, res) {
    if (!hosts.includes(req.headers.host)) throw fail(403, '請用這台電腦視窗上的網址');
    const { origin } = req.headers;
    if (origin !== undefined && !hosts.some(host => origin === `http://${host}`)) throw fail(403, '不接受這個來源');
    let url;
    try { url = new URL(req.url, 'http://boss.invalid'); } catch { throw fail(400, '網址格式不對'); }
    const { pathname } = url;
    if (Object.hasOwn(API, pathname)) {
      if (req.method !== 'POST') throw fail(405, '方法不對');
      const result = act(pathname, await readBody(req, API[pathname]));
      json(res, 200, result);
      if (game.stamp !== sentStamp) broadcast();
      return;
    }
    if (req.method !== 'GET') throw fail(405, '方法不對');
    if (pathname === '/api/events') return openEvents(req, res, url.searchParams.get('conn') ?? '');
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    const file = files.get(pathname === '/' ? '/index.html' : pathname);
    if (!file) throw fail(404, '沒有這個頁面');
    res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store' });
    res.end(file.body);
  }

  const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.on('error', () => {});
    handle(req, res).catch(error => {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (!req.complete) res.setHeader('Connection', 'close'); // 沒讀完的內容不再讀
      json(res, error.status ?? 500, { error: error.status ? error.message : '處理失敗' });
    });
  });
  server.on('clientError', (error, socket) => socket.destroy());
  const busy = () => Object.assign(new Error(`連接埠 ${port} 已經被別的程式用了。`), { code: 'EADDRINUSE' });
  if (port && await portBusy(port)) throw busy();
  await new Promise((resolve, reject) => {
    server.once('error', error => reject(error.code === 'EADDRINUSE' ? busy() : error));
    server.listen(port, HOST, resolve);
  });
  const bound = server.address().port;
  hosts = [`${HOST}:${bound}`, `localhost:${bound}`];

  const timer = setInterval(() => {
    const time = now();
    rules.tick(game, time, random);
    bots.step(game, time);
    if (game.stamp !== sentStamp || time - sentAt >= STATE_MS) broadcast();
  }, TICK_MS);

  return {
    port: bound,
    url: `http://${HOST}:${bound}/`,
    game,
    async close() {
      clearInterval(timer);
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

// ---------- 啟動 ----------
// 視窗只在啟動時印一次：Windows 上用滑鼠點選視窗文字會讓輸出暫停，之後不再印就不會卡住服務。
async function main() {
  const { BOSS_PORT, BOSS_NO_OPEN, BOSS_MATCH_SECONDS } = process.env;
  let boss;
  try {
    boss = await createBossServer({ port: BOSS_PORT ? Number(BOSS_PORT) : PORT, matchSeconds: Number(BOSS_MATCH_SECONDS) || undefined });
  } catch (error) {
    console.log(error.code === 'EADDRINUSE' ? `${error.message}請先關掉它（可能是另一個大魔王視窗），再雙擊一次。` : `沒有啟動：${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`打大魔王（試玩版，不存成績）\n\n請用瀏覽器打開：${boss.url}\n（只有這台電腦連得到）\n\n關掉這個視窗就停止。`);
  if (!BOSS_NO_OPEN && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '""', boss.url], { stdio: 'ignore', windowsVerbatimArguments: true }).on('error', () => {});
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) await main();
