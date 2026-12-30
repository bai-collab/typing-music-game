import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBossServer, blankRecordUrl, addBoss } from '../server.mjs';
import { RULES, STYLES, TENSIONS } from '../rules.mjs';
import { chooseAddress, readRemembered } from '../address.mjs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const serverFile = fileURLToPath(new URL('../server.mjs', import.meta.url));
const gameFile = name => fs.readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// 連上單向連線，把收到的原始文字和最後一次狀態都記下來。
async function listen(base, conn) {
  const abort = new AbortController();
  const response = await fetch(`${base}api/events?conn=${conn}`, { signal: abort.signal });
  const stream = { raw: '', state: null, gone: false, close: () => abort.abort() };
  (async () => {
    let rest = '';
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      stream.raw += chunk;
      rest += chunk;
      const parts = rest.split('\n\n');
      rest = parts.pop();
      for (const part of parts) {
        const data = JSON.parse(part.slice(part.indexOf('data: ') + 6));
        if (data.state) stream.state = data.state;
        if (data.gone) stream.gone = true;
      }
    }
  })().catch(() => {});
  return stream;
}

const until = async (check, ms = 3000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (check()) return;
  assert.fail('等太久了');
};

const post = async (base, path, body, headers = {}) => {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: response.status, text: await response.text() };
};

// fetch 不讓人改 Host，這裡用 http.request。
const rawGet = (port, path, headers = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path, headers }, res => {
    let body = '';
    res.on('data', chunk => (body += chunk));
    res.on('end', () => resolve({ status: res.statusCode, body }));
  });
  req.on('error', reject);
  req.end();
});

test('試算表網址一定清空；找不到剛好一處就拒絕啟動', () => {
  const served = blankRecordUrl(gameFile('record.js'));
  assert.ok(served.includes("const RECORD_URL = '';"));
  assert.ok(!served.includes('script.google'));
  assert.throws(() => blankRecordUrl('const x = 1;'), /剛好一行/);
  assert.throws(() => blankRecordUrl("const RECORD_URL = 'a';\nconst RECORD_URL = 'b';"), /剛好一行/);
  assert.throws(() => blankRecordUrl("const RECORD_URL = 'a';\n// https://script.google.com/x"), /仍有/);
  assert.throws(() => addBoss('<head></head>'), /game\.js/);
});

test('公開首頁沒有大魔王程式，服務送出的才有', async () => {
  assert.ok(!gameFile('index.html').includes('boss'));
  const boss = await createBossServer({ port: 0 });
  try {
    const html = await (await fetch(boss.url)).text();
    assert.match(html, /boss\/boss\.css/);
    assert.ok(html.indexOf('boss/client.js') < html.indexOf('src="game.js"'));
    const record = await (await fetch(`${boss.url}record.js`)).text();
    assert.ok(!record.includes('script.google'));
  } finally { await boss.close(); }
});

test('清單外的檔案、別的 Host 和來源、過大和格式錯的 POST 都拒絕', async () => {
  const boss = await createBossServer({ port: 0 });
  const { url, port } = boss;
  try {
    for (const path of ['/index.html', '/', '/game.js', '/sprites/battle.js', '/boss/client.js', '/teacher', '/boss/teacher.js', '/boss/teacher.css']) {
      assert.equal((await rawGet(port, path)).status, 200, path);
    }
    for (const path of ['/README.md', '/google-sheet/Code.gs', '/boss/server.mjs', '/boss/rules.mjs', '/check-sprites.mjs',
      '/boss/connection-test/server.mjs', '/boss/levels.local.json', '/boss/address.local.json', '/boss/address.mjs', '/boss/bots.mjs', '/boss/teacher.html', '/api/start', '/api/again', '/../../AGENTS.md', '/%2e%2e/%2e%2e/AGENTS.md', '/sprites/..%2frecord.js', '/start-boss.cmd', '/constructor']) {
      assert.equal((await rawGet(port, path)).status, 404, path);
    }
    assert.equal((await rawGet(port, '/', { Host: 'evil.example' })).status, 403);
    assert.equal((await rawGet(port, '/', { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await rawGet(port, '/', { Host: `localhost:${port}` })).status, 200);
    const good = { seat: '30105', token: 'abcdefgh', grade: '三年級' };
    assert.equal((await post(url, 'api/join', good, { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await post(url, 'api/join', good, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await post(url, 'api/join', 'x'.repeat(5000))).status, 413);
    assert.equal((await post(url, 'api/join', '{oops')).status, 400);
    for (const bad of [{ ...good, birthday: '0817' }, { ...good, seat: '30105_0817' }, { ...good, seat: '301050817' },
      { ...good, seat: 30105 }, { ...good, token: 'A B' }, { ...good, grade: '七年級' }, { seat: '30105' }, [1], null]) {
      const reply = await post(url, 'api/join', bad);
      assert.equal(reply.status, 400, JSON.stringify(bad));
      assert.ok(!reply.text.includes('0817'), '拒絕時不把收到的內容送回');
    }
    assert.equal(boss.game.players.size, 0);
    assert.equal((await rawGet(port, '/api/join')).status, 405);
  } finally { await boss.close(); }
});

test('連接埠被佔用就拒絕，不動別人的程式', async () => {
  const other = http.createServer((req, res) => res.end('別人的'));
  await new Promise(resolve => other.listen(0, '127.0.0.1', resolve));
  try {
    await assert.rejects(createBossServer({ port: other.address().port }), { code: 'EADDRINUSE' });
    assert.equal((await rawGet(other.address().port, '/')).body, '別人的');
  } finally { other.close(); }
});

test('兩台電腦一起打：開始按兩次、重送、同座號、接手、重新整理接續', async () => {
  const boss = await createBossServer({ port: 0 });
  const { url } = boss;
  const streams = [];
  try {
    const join = async (seat, token) => JSON.parse((await post(url, 'api/join', { seat, token, grade: '三年級' })).text);
    const a = await join('30101', 'aaaaaaaa'), b = await join('30102', 'bbbbbbbb');
    const sa = await listen(url, a.conn), sb = await listen(url, b.conn);
    streams.push(sa, sb);
    await until(() => sa.state?.humans.length === 2);
    const { round } = sa.state;
    const start = { round, bots: 3, speed: 'slow', level: 1, scale: 'normal', style: 'even', tension: 'relaxed' };
    await Promise.all([post(url, 'api/teacher/start', start), post(url, 'api/teacher/start', start)]);
    await until(() => sb.state?.phase === 'playing');
    assert.equal(boss.game.players.size, 5);
    assert.equal(sb.state.bossMax, Math.round(5 * RULES.HP_PER_PLAYER['三年級'] * (RULES.HP_SMALL[4] ?? 1)));

    const startedHp = boss.game.bossHp;
    const report = { conn: a.conn, round, seq: 1, correct: 7, wrong: 0, recent: '1111111', words: 1, missed: 0, streak: 7, done: [] };
    for (let i = 0; i < 10; i += 1) await post(url, 'api/report', report);
    // 假同學也在打，所以只算這個人自己的份。
    assert.equal(boss.game.players.get('30101').correct, 7);
    // 假同學的連線編號不能從外面冒用。
    const bot = [...boss.game.players.values()].find(p => p.bot);
    assert.equal(JSON.parse((await post(url, 'api/report', { ...report, conn: bot.conn, seq: 1000, correct: 999999 })).text).reason, 'unknown');
    assert.equal(boss.game.phase, 'playing');
    const others = [...boss.game.players.values()].filter(p => p.bot).reduce((sum, p) => sum + p.correct, 0);
    assert.equal((startedHp - boss.game.bossHp) / 1000, 7 + others);

    assert.deepEqual(await join('30101', 'cccccccc'), { ok: false, reason: 'busy' }); // 原本那台還在線上

    // 重新整理：同一個分頁的代號馬上接得回來，舊連線收到通知。
    const again = await join('30101', 'aaaaaaaa');
    assert.equal(again.state.me.correct, 7);
    await until(() => sa.gone);
    // 學生畫面靠 gone／unknown 決定要退出還是重新進場：回報被拒時也要帶著，不能只有 reason。
    assert.deepEqual(JSON.parse((await post(url, 'api/report', { ...report, seq: 50, correct: 99 })).text), { ok: false, reason: 'unknown', gone: true });
    assert.deepEqual(JSON.parse((await post(url, 'api/report', { ...report, conn: 'z'.repeat(16) })).text), { ok: false, reason: 'unknown', unknown: true });
    assert.equal(boss.game.players.get('30101').correct, 7);

    // 斷線超過 10 秒，別台才接得走。
    const sa2 = await listen(url, again.conn);
    await until(() => boss.game.players.get('30101').online);
    sa2.close();
    await until(() => !boss.game.players.get('30101').online);
    assert.equal((await join('30101', 'cccccccc')).reason, 'busy');
    boss.game.players.get('30101').offlineAt -= 10000;
    assert.equal((await join('30101', 'cccccccc')).ok, true);
  } finally {
    streams.forEach(stream => stream.close());
    await boss.close();
  }
});

test('真的起服務：單向連線和主控台的全部內容都找不到生日四碼', { timeout: 30000 }, async () => {
  const child = spawn(process.execPath, [serverFile], { env: { ...process.env, BOSS_PORT: '0', BOSS_NO_OPEN: '1' } });
  let output = '';
  child.stdout.on('data', chunk => (output += chunk));
  child.stderr.on('data', chunk => (output += chunk));
  let stream;
  try {
    await until(() => /http:\/\/127\.0\.0\.1:\d+\//.test(output), 8000);
    const url = output.match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
    const replies = [];
    const send = async (path, body) => {
      const reply = await post(url, path, body);
      replies.push(reply.text);
      return reply;
    };
    await send('api/join', { seat: '30105_0817', token: 'abcdefgh', grade: '三年級' });
    await send('api/join', { seat: '30105', token: 'abcdefgh', grade: '三年級', studentId: '30105_0817' });
    await send('api/join', '{"seat":"30105_0817"');
    const me = JSON.parse((await send('api/join', { seat: '30105', token: 'abcdefgh', grade: '三年級' })).text);
    stream = await listen(url, me.conn);
    const { round } = me.state;
    await send('api/teacher/start', { round, bots: 9, speed: 'fast', level: 1, scale: 'normal', style: 'even', tension: 'relaxed' });
    await send('api/teacher/aimme', { conn: me.conn, round });
    await send('api/badges', { conn: me.conn, attack: 2, hearts: 1, shield: 1 });
    await send('api/report', { conn: me.conn, round, seq: 1, correct: 12, wrong: 1, recent: '1111111111110', words: 2, missed: 0, streak: 12, done: [] });
    await sleep(2500);
    assert.equal(stream.state.phase, 'playing');
    const everything = output + stream.raw + replies.join('');
    assert.ok(!everything.includes('0817'), '出現了生日四碼');
    assert.equal(output.split('\n').filter(Boolean).length, 4, '啟動後不再印東西');
  } finally {
    stream?.close();
    child.kill();
  }
});

// 一台只送請求、不畫畫面的學生電腦。
async function student(url, seat, grade = '三年級') {
  const me = JSON.parse((await post(url, 'api/join', { seat, token: `token${seat}`, grade })).text);
  const stream = await listen(url, me.conn);
  await until(() => stream.state);
  let seq = 0, correct = 0;
  return {
    conn: me.conn, stream,
    type: (letters, done = []) => post(url, 'api/report', { conn: me.conn, round: stream.state.round, seq: ++seq, correct: correct += letters,
      wrong: 0, recent: '1'.repeat(Math.min(30, correct)), words: Math.floor(correct / 4), missed: 0, streak: correct, done }),
  };
}
const teacher = async (url, action, body) => JSON.parse((await post(url, `api/teacher/${action}`, body)).text);

test('全班版：老師開始和結束；不能指定瞄準；不存成績時清掉網址，要存時保留原網址', async () => {
  const boss = await createBossServer({ port: 0, mode: 'class' });
  const saving = await createBossServer({ port: 0, mode: 'class', save: true });
  let me;
  try {
    assert.ok(!(await (await fetch(`${boss.url}record.js`)).text()).includes('script.google'));
    assert.equal(await (await fetch(`${saving.url}record.js`)).text(), gameFile('record.js'));
    assert.match(await (await fetch(boss.url)).text(), /name="boss-mode" content="class"/);
    me = await student(boss.url, '30101');
    const { round } = me.stream.state;
    const start = { round, bots: 0, speed: 'normal', level: 1, scale: 'normal', style: 'even', tension: 'relaxed' };
    assert.deepEqual(await teacher(boss.url, 'start', { ...start, level: 2 }), { ok: false, reason: 'level' });
    assert.deepEqual(await teacher(boss.url, 'start', start), { ok: true });
    assert.deepEqual(await teacher(boss.url, 'start', start), { ok: false });
    assert.equal((await post(boss.url, 'api/teacher/aimme', { conn: me.conn, round })).status, 403);
    assert.equal((await post(boss.url, 'api/start', start)).status, 405); // 學生端的舊入口已經拿掉
    assert.deepEqual(await teacher(boss.url, 'end', { round }), { ok: true });
    assert.deepEqual(await teacher(boss.url, 'end', { round }), { ok: false });
    assert.deepEqual(await teacher(boss.url, 'again', { round }), { ok: true });
    assert.deepEqual(await teacher(boss.url, 'again', { round }), { ok: false });
  } finally {
    me?.stream.close();
    await boss.close();
    await saving.close();
  }
});

test('老師畫面的單向連線：看得到進場的人、班級、網址，沒有打錯次數', async () => {
  const boss = await createBossServer({ port: 0, mode: 'class' });
  const abort = new AbortController();
  let me;
  try {
    const response = await fetch(`${boss.url}api/teacher/events`, { signal: abort.signal });
    let raw = '';
    (async () => { for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) raw += chunk; })().catch(() => {});
    me = await student(boss.url, '30107');
    await until(() => raw.includes('30107'));
    const state = JSON.parse(raw.trim().split(/\n\n/).at(-1).slice(6)).state;
    assert.equal(state.classCode, '301');
    assert.equal(state.unlocked, 1);
    assert.deepEqual(state.urls, [boss.url]);
    assert.equal(state.players[0].number, 7);
    assert.ok(!/"(wrong|recent|correct)"/.test(raw));
  } finally {
    abort.abort();
    me?.stream.close();
    await boss.close();
  }
});

test('等級紀錄：打贏才寫、重送不多升、重開後讀得回來；壞掉的紀錄不蓋掉', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'boss-levels-'));
  const levelsFile = path.join(folder, 'levels.local.json');
  const saved = () => (fs.existsSync(levelsFile) ? fs.readFileSync(levelsFile, 'utf8') : '');
  const unlocked = () => JSON.parse(saved())['301'].unlocked;
  const play = async (level, scale) => {
    const boss = await createBossServer({ port: 0, mode: 'class', levelsFile, rules: { HP_PER_PLAYER: { 三年級: 8, all: 8 }, MAX_LETTERS_PER_SECOND: 1e6 } });
    let me;
    try {
      me = await student(boss.url, '30101');
      const { round } = me.stream.state;
      assert.deepEqual(await teacher(boss.url, 'start', { round, bots: 0, speed: 'normal', level, scale, style: 'even', tension: 'relaxed' }), { ok: true });
      await until(() => me.stream.state.phase === 'playing');
      for (let i = 0; i < 3; i += 1) await me.type(100);
      await until(() => me.stream.state.phase === 'over');
      assert.equal(me.stream.state.outcome, 'win');
    } finally {
      me?.stream.close();
      await boss.close();
    }
  };
  try {
    await play(1, 'low');
    assert.equal(unlocked(), 1, '少一點打贏不升級');
    await play(1, 'normal');
    assert.equal(unlocked(), 2);
    await play(1, 'normal'); // 再打一次第 1 級
    assert.equal(unlocked(), 2, '不會多升');
    await play(2, 'normal');
    assert.equal(unlocked(), 3);
    assert.equal(JSON.parse(saved())['301'].level, 3, '開到新的一級，下次預設選它');
    fs.writeFileSync(levelsFile, '{壞掉');
    await play(1, 'normal');
    assert.equal(saved(), '{壞掉', '讀不懂的紀錄不蓋掉');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

// ---------- 全班連線 ----------
// 從另一個來源位址連進來。127.0.0.2 也在這台電腦裡，但對服務來說「來源和自己的位址不同」，和別台電腦一樣。
const fromElsewhere = (port, path, { method = 'GET', body, localAddress = '127.0.0.2', headers = {} } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path, method, localAddress, agent: false, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers } }, res => {
    let text = '';
    res.on('data', chunk => (text += chunk));
    res.on('end', () => resolve({ status: res.statusCode, text }));
  });
  req.on('error', reject);
  req.end(body && JSON.stringify(body));
});

test('老師的畫面和動作：別的來源位址全部拒絕，遊戲不受影響；學生的動作可以用', async () => {
  for (const mode of ['class', 'trial']) {
    const boss = await createBossServer({ port: 0, mode });
    let me;
    try {
      const { port } = boss;
      const joined = await fromElsewhere(port, '/api/join', { method: 'POST', body: { seat: '30101', token: 'abcdefgh', grade: '三年級' } });
      const { conn, state: { round } } = JSON.parse(joined.text);
      me = await listen(boss.url, conn);
      await until(() => me.state);
      const start = { round, bots: 0, speed: 'normal', level: 1, scale: 'normal', style: 'even', tension: 'relaxed' };
      const actions = [['/api/teacher/pick', { style: 'tank', tension: 'tense' }], ['/api/teacher/start', start], ['/api/teacher/end', { round }], ['/api/teacher/again', { round }], ['/api/teacher/aimme', { conn, round }]];
      const refused = async () => {
        assert.equal((await fromElsewhere(port, '/teacher')).status, 403);
        assert.equal((await fromElsewhere(port, '/api/teacher/events')).status, 403);
        for (const [path, body] of actions) {
          assert.equal((await fromElsewhere(port, path, { method: 'POST', body })).status, 403, path);
          // 自己加標頭假裝是老師的電腦也沒用。
          assert.equal((await fromElsewhere(port, path, { method: 'POST', body, headers: { 'X-Forwarded-For': '127.0.0.1', Origin: `http://127.0.0.1:${port}` } })).status, 403, path);
        }
      };
      await refused();
      assert.equal(boss.game.phase, 'lobby');
      assert.deepEqual(await teacher(boss.url, 'start', start), { ok: true }); // 教師電腦自己可以
      await refused();
      assert.equal(boss.game.phase, 'playing');
      assert.equal(boss.game.forced, null);
      const report = { conn, round, seq: 1, correct: 3, wrong: 0, recent: '111', words: 1, missed: 0, streak: 3, done: [] };
      assert.equal((await fromElsewhere(port, '/api/report', { method: 'POST', body: report })).status, 200);
      assert.equal(boss.game.players.get('30101').correct, 3);
      await teacher(boss.url, 'end', { round });
      await refused();
      assert.equal(boss.game.phase, 'over');
    } finally {
      me?.close();
      await boss.close();
    }
  }
});

test('兩個連接埠共用同一場；一個被佔用就用另一個；兩個都被佔用才失敗；不接受跨埠的來源', async () => {
  const taken = http.createServer((req, res) => res.end('別人的'));
  await new Promise(resolve => taken.listen(0, '127.0.0.1', resolve));
  const busy = taken.address().port;
  const boss = await createBossServer({ ports: [0, 0], mode: 'class' });
  let a, b;
  try {
    assert.equal(boss.urls.length, 2);
    a = await student(boss.urls[0], '30101');
    b = await student(boss.urls[1], '30102');
    await until(() => a.stream.state.humans.length === 2 && b.stream.state.humans.length === 2);
    const [first, second] = boss.urls.map(url => url.slice(0, -1));
    assert.equal((await post(boss.urls[1], 'api/leave', { conn: 'x' }, { Origin: first })).status, 403);
    assert.equal((await post(boss.urls[1], 'api/leave', { conn: 'x' }, { Origin: second })).status, 200);
    const half = await createBossServer({ ports: [busy, 0] });
    assert.deepEqual([half.urls.length, half.busyPorts], [1, [busy]]);
    await half.close();
    await assert.rejects(createBossServer({ ports: [busy, busy] }), { code: 'EADDRINUSE' });
    assert.equal((await rawGet(busy, '/')).body, '別人的');
  } finally {
    a?.stream.close();
    b?.stream.close();
    await boss.close();
    taken.close();
  }
});

test('同時連線數有上限，超過的直接關掉；放掉以後還能用', async () => {
  const boss = await createBossServer({ port: 0 });
  const sockets = [];
  try {
    let closed = 0;
    for (let i = 0; i < 340; i += 1) {
      const socket = net.connect({ port: boss.port, host: '127.0.0.1' });
      socket.on('error', () => {}).on('close', () => { closed += 1; });
      sockets.push(socket);
    }
    await until(() => closed >= 40);
    assert.ok(closed < 340); // 同時湧進來時，系統也會自己先擋掉一些
    sockets.forEach(socket => socket.destroy());
    await sleep(200);
    assert.equal((await rawGet(boss.port, '/')).status, 200);
  } finally {
    sockets.forEach(socket => socket.destroy());
    await boss.close();
  }
});

// 時鐘可以往前撥的服務，不用真的等十秒。
async function clocked(options = {}) {
  let skip = 0;
  const boss = await createBossServer({ port: 0, mode: 'class', now: () => performance.now() + skip, ...options });
  return { boss, forward: ms => { skip += ms; } };
}
const ask = async (url, conn, state = true, delay = 30) => JSON.parse((await post(url, 'api/poll', { conn, delay, state })).text);

test('備用連線：每秒問一次也算在線上，訊息和一直開著的連線一樣；停止問 5 秒才算斷線', async () => {
  const { boss, forward } = await clocked();
  const { url, game } = boss;
  let me;
  try {
    me = await student(url, '30101');
    const other = JSON.parse((await post(url, 'api/join', { seat: '30102', token: 'bbbbbbbb', grade: '三年級' })).text);
    const player = game.players.get('30102');
    assert.equal(player.online, false);
    // 只量延遲、不拿狀態，不會讓沒有連線的人變成在線上。
    assert.deepEqual(await ask(url, other.conn, false), {});
    assert.equal(player.online, false);
    const got = await ask(url, other.conn);
    assert.equal(player.online, true);
    assert.ok(got.n > other.n);
    assert.deepEqual(Object.keys(got.state).sort(), Object.keys(me.stream.state).sort());
    assert.equal(got.state.me.number, 2);
    forward(4000);
    await sleep(250);
    assert.equal(player.online, true);
    await ask(url, other.conn);
    forward(4000);
    await sleep(250);
    assert.equal(player.online, true);
    forward(1500);
    await until(() => !player.online);
    await ask(url, other.conn); // 回來就接上，不用重新進場
    assert.equal(player.online, true);

    assert.deepEqual(await ask(url, 'a'.repeat(16)), { unknown: true });
    for (const bad of [{ conn: other.conn, delay: 1.5, state: true }, { conn: other.conn, delay: 99999999, state: true }, { conn: other.conn, delay: -2, state: true },
      { conn: other.conn, delay: 5, state: 1 }, { conn: other.conn, delay: 5 }]) assert.equal((await post(url, 'api/poll', bad)).status, 400);
    // 換人接手以後，舊的那台會知道自己被換掉，不會一直搶回來。
    await post(url, 'api/join', { seat: '30102', token: 'bbbbbbbb', grade: '三年級' });
    assert.deepEqual(await ask(url, other.conn), { gone: true });
  } finally {
    me?.stream.close();
    await boss.close();
  }
});

test('SSE 換成備用連線、兩種同時開著：不誤判離線、不取消瞄準、不重複計算；老師看得到用哪一種和延遲', async () => {
  const { boss, forward } = await clocked({ rules: { MIN_LETTERS: 5, AIM_EVERY_SECONDS: 20, HP_SMALL: [], HP_PER_PLAYER: { 三年級: 275, all: 275 } } });
  const { url, game } = boss;
  let me;
  const abort = new AbortController();
  try {
    let raw = '';
    const response = await fetch(`${url}api/teacher/events`, { signal: abort.signal });
    (async () => { for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) raw += chunk; })().catch(() => {});
    const seen = () => JSON.parse(raw.trim().split(/\n\n/).filter(part => part.endsWith('}')).at(-1).slice(6)).state.players[0];
    me = await student(url, '30101');
    await ask(url, me.conn, false, 40);
    await until(() => seen()?.delay === 40);
    assert.equal(seen().polling, false);
    await teacher(url, 'start', { round: game.round, bots: 0, speed: 'normal', level: 1, scale: 'normal', style: 'even', tension: 'relaxed' });
    await until(() => me.stream.state.phase === 'playing');
    await me.type(12);
    forward(9000);
    await ask(url, me.conn, false);
    forward(9000);
    await ask(url, me.conn, false);
    forward(3000);
    await until(() => game.aim);
    const { aim } = game, { readySince } = game.players.get('30101');
    // 兩種同時開著，同一份進度各自重送。
    await ask(url, me.conn, true, 900);
    await me.type(3);
    const hp = game.bossHp;
    await Promise.all([ask(url, me.conn), ask(url, me.conn)]);
    assert.equal(game.bossHp, hp);
    me.stream.close();
    await sleep(100);
    for (let i = 0; i < 4; i += 1) { await sleep(500); await ask(url, me.conn, true, 900); }
    assert.equal(game.aim, aim, '換連線方式時瞄準還在');
    assert.equal(game.players.get('30101').readySince, readySince, '中間沒有離線過');
    await until(() => seen().polling && seen().delay === 900);
  } finally {
    abort.abort();
    me?.stream.close();
    await boss.close();
  }
});

test('連線看起來開著、但那台電腦 10 秒沒有任何請求（直接關電源）：算斷線', async () => {
  const { boss, forward } = await clocked();
  let me;
  try {
    me = await student(boss.url, '30101');
    const player = boss.game.players.get('30101');
    forward(9000);
    await ask(boss.url, me.conn, false);
    forward(9000);
    await sleep(300);
    assert.equal(player.online, true);
    forward(3000);
    await sleep(300);
    forward(2000);
    await until(() => !player.online);
  } finally {
    me?.stream.close();
    await boss.close();
  }
});

test('挑網路位址：只有一個私人位址就直接用；好幾個就問、記住；學校公開網段問一次', async () => {
  const card = address => [{ address, internal: false }];
  const asked = answers => { const said = []; const ask = async question => { said.push(question); return answers.shift() ?? null; }; return { ask, said }; };
  const lan = [192, 168, 1, 20].join('.');
  const one = { 乙太網路: card(lan), 'vEthernet (WSL)': card('172.19.0.1'), Loopback: [{ address: '127.0.0.1', internal: true }], 自動: card('169.254.3.4') };
  assert.equal((await chooseAddress({ interfaces: one })).address, lan);
  const two = { 乙太網路: card('163.17.5.9'), 'Wi-Fi': card('10.0.0.8') };
  assert.match((await chooseAddress({ interfaces: two })).error, /雙擊 start-boss\.cmd/);
  const pick = asked(['9', 'x', '2']);
  const chosen = await chooseAddress({ interfaces: two, ask: pick.ask });
  assert.deepEqual([chosen.address, chosen.remember, pick.said.length], ['10.0.0.8', true, 3]);
  assert.equal((await chooseAddress({ interfaces: two, remembered: { address: '163.17.5.9', name: '乙太網路' } })).address, '163.17.5.9');
  assert.ok((await chooseAddress({ interfaces: two, remembered: { address: '1.2.3.4', name: '乙太網路' } })).error, '位址變了就要重問');
  const school = { 乙太網路: card('163.17.5.9') };
  assert.equal((await chooseAddress({ interfaces: school, ask: asked(['y']).ask })).address, '163.17.5.9');
  assert.ok((await chooseAddress({ interfaces: school, ask: asked(['n']).ask })).error);
  assert.match((await chooseAddress({ interfaces: {} })).error, /沒有連上網路/);
  assert.ok((await chooseAddress({ interfaces: one, wanted: '10.9.9.9' })).error);
  assert.equal(readRemembered('不存在的檔案.json'), null);
});

// ---------- 老師選的徽章方向和緊張程度、班級記憶 ----------
const teacherNow = async url => {
  const abort = new AbortController();
  const response = await fetch(`${url}api/teacher/events`, { signal: abort.signal });
  let raw = '';
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) { raw += chunk; if (raw.includes('\n\n')) break; }
  abort.abort();
  return JSON.parse(raw.slice(6, raw.indexOf('\n\n'))).state;
};
const startBody = (round, extra = {}) => ({ round, bots: 0, speed: 'normal', level: 1, scale: 'normal', style: 'even', tension: 'relaxed', ...extra });

test('老師選的設定：只收清單裡的、預覽讓學生畫面跟著變、重送開始不改、開打後不能改', async () => {
  const boss = await createBossServer({ port: 0, mode: 'class' });
  const { url, game } = boss;
  let me;
  try {
    me = await student(url, '30101');
    const { round } = me.stream.state;
    assert.equal(me.stream.state.setting.style, 'even');
    const { style, ...missing } = startBody(round);
    assert.equal((await post(url, 'api/teacher/start', missing)).status, 400);
    assert.equal((await post(url, 'api/teacher/start', startBody(round, { style: 1 }))).status, 400);
    assert.deepEqual(await teacher(url, 'start', startBody(round, { style: 'x' })), { ok: false });
    assert.deepEqual(await teacher(url, 'start', startBody(round, { tension: 'constructor' })), { ok: false });
    assert.deepEqual(await teacher(url, 'pick', { style: 'x', tension: 'tense' }), { ok: false });
    assert.equal(game.phase, 'lobby');
    assert.deepEqual(await teacher(url, 'pick', { style: 'attack', tension: 'tense' }), { ok: true });
    await until(() => me.stream.state.setting.style === 'attack' && me.stream.state.me.defendSeconds === 22);
    assert.deepEqual(await teacher(url, 'start', startBody(round, { style: 'tank', tension: 'tense' })), { ok: true });
    assert.deepEqual(await teacher(url, 'start', startBody(round, { style: 'attack' })), { ok: false });
    assert.deepEqual(await teacher(url, 'pick', { style: 'even', tension: 'relaxed' }), { ok: false });
    assert.deepEqual([game.style, game.tension], ['tank', 'tense']);
    await teacher(url, 'end', { round });
    await teacher(url, 'again', { round });
    assert.deepEqual([game.style, game.tension], ['tank', 'tense']);
  } finally {
    me?.stream.close();
    await boss.close();
  }
});

test('班級設定：照班級三碼記住、重開後帶出；舊格式讀得進來；混班不記也不帶出', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'boss-setting-'));
  const levelsFile = path.join(folder, 'levels.local.json');
  fs.writeFileSync(levelsFile, '{"301":3}');
  const read = () => JSON.parse(fs.readFileSync(levelsFile, 'utf8'));
  const session = async (seats, work) => {
    const boss = await createBossServer({ port: 0, mode: 'class', levelsFile });
    const students = [];
    try {
      for (const seat of seats) students.push(await student(boss.url, seat));
      await work(boss.url, students[0].stream.state.round);
    } finally {
      students.forEach(item => item.stream.close());
      await boss.close();
    }
  };
  const chosen = { style: 'attack', tension: 'tense', scale: 'low', level: 2 };
  const kept = { 301: { unlocked: 3, ...chosen } };
  try {
    await session(['30101'], async (url, round) => {
      const before = await teacherNow(url);
      assert.deepEqual(before.memory, { code: '301', saved: null });
      assert.equal(before.unlocked, 3, '舊格式的開到第幾級還在');
      assert.deepEqual(await teacher(url, 'start', startBody(round, chosen)), { ok: true });
      assert.deepEqual(await teacher(url, 'start', startBody(round, { style: 'tank' })), { ok: false });
    });
    assert.deepEqual(read(), kept, '重送的開始沒有蓋掉');
    await session(['30101'], async url => {
      const state = await teacherNow(url);
      assert.deepEqual(state.memory, { code: '301', saved: chosen });
      assert.equal(state.unlocked, 3);
    });
    await session(['30101', '30201'], async (url, round) => {
      assert.deepEqual((await teacherNow(url)).memory, { code: '', saved: null });
      assert.deepEqual(await teacher(url, 'start', startBody(round, { style: 'tank' })), { ok: true });
    });
    assert.deepEqual(read(), kept, '混班不記');
    const broken = '{"301":{"unlocked":3,"style":"x","tension":"tense","scale":"less","level":2}}';
    fs.writeFileSync(levelsFile, broken);
    await session(['30101'], async (url, round) => {
      assert.match((await teacherNow(url)).levelNote, /讀不出來/);
      assert.deepEqual(await teacher(url, 'start', startBody(round)), { ok: true });
    });
    assert.equal(fs.readFileSync(levelsFile, 'utf8'), broken, '讀不懂的紀錄不蓋掉');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('三段版存的血量代號換成倍率最接近的新選項', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'boss-legacy-'));
  const levelsFile = path.join(folder, 'levels.local.json');
  const record = scale => ({ unlocked: 2, style: 'even', tension: 'relaxed', scale, level: 1 });
  fs.writeFileSync(levelsFile, JSON.stringify({ 301: record('less'), 302: record('normal'), 303: record('more') }));
  try {
    for (const [code, want] of [['301', 'lowest'], ['302', 'normal'], ['303', 'highest']]) {
      const boss = await createBossServer({ port: 0, mode: 'class', levelsFile });
      let me;
      try {
        me = await student(boss.url, `${code}01`);
        const state = await teacherNow(boss.url);
        assert.equal(state.levelNote, '');
        assert.equal(state.memory.saved.scale, want, code);
      } finally {
        me?.stream.close();
        await boss.close();
      }
    }
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('自動試打：只有自動試打版有 /auto；座號不重複、重問拿同一個；不存成績', async () => {
  for (const mode of ['class', 'trial']) {
    const plain = await createBossServer({ port: 0, mode });
    try {
      for (const path of ['/auto', '/boss/auto.js', '/api/auto']) assert.equal((await rawGet(plain.port, path)).status, 404, `${mode} ${path}`);
      assert.equal((await post(plain.url, 'api/auto', { token: 'abcdefgh' })).status, 404);
    } finally { await plain.close(); }
  }
  await assert.rejects(createBossServer({ port: 0, mode: 'class', auto: true, save: true }), /不能存成績/);
  await assert.rejects(createBossServer({ port: 0, mode: 'class', auto: true, levelsFile: 'x.json' }), /班級紀錄/);
  let clock = 0;
  const boss = await createBossServer({ port: 0, mode: 'class', auto: true, now: () => clock });
  const { url, port } = boss;
  const seat = async token => JSON.parse((await post(url, 'api/auto', { token })).text);
  try {
    assert.ok((await rawGet(port, '/auto')).body.includes('<script src="boss/auto.js"></script>'));
    assert.ok(!(await rawGet(port, '/')).body.includes('boss/auto.js'), '一般網址可以自己打');
    assert.match((await rawGet(port, '/record.js')).body, /const RECORD_URL = '';/);
    assert.equal((await post(url, 'api/auto', { token: 'A B' })).status, 400);
    // 坐滿的電腦同時來要，每台都不一樣；重問還是同一個；再多一台就沒有位子。
    const tokens = Array.from({ length: RULES.MAX_PLAYERS }, (_, i) => `computer${i}`);
    const got = await Promise.all(tokens.map(seat));
    assert.equal(new Set(got.map(reply => reply.seat)).size, RULES.MAX_PLAYERS);
    assert.ok(got.every(reply => /^301[0-9]{2}$/.test(reply.seat)));
    assert.deepEqual(await Promise.all(tokens.map(seat)), got);
    assert.equal((await seat('latecomer')).ok, false);
    // 進場的人座號一直是他的；拿了座號沒進場的，過一陣子讓給別台。
    const first = tokens[got.findIndex(reply => reply.seat === '30101')];
    const { conn } = JSON.parse((await post(url, 'api/join', { seat: '30101', token: first, grade: '三年級' })).text);
    const stream = await listen(url, conn);
    await until(() => stream.state);
    clock += 16000;
    await post(url, 'api/poll', { conn, delay: 1, state: true });
    assert.equal((await seat(first)).seat, '30101');
    assert.equal((await seat('latecomer')).seat, '30102');
    // 走開太久、座號已經發給別台：原本那台回來要拿到別的座號。
    stream.close();
    await sleep(200); // 等服務發現連線關了，時鐘再往前走
    clock += 6000;
    await until(() => !boss.game.players.get('30101').online, 8000);
    clock += 11000;
    const taker = (await seat('takeover')).seat;
    assert.equal(taker, '30101');
    assert.notEqual((await seat(first)).seat, '30101');
    // 座號被用正常網址的人坐走，換到別號以後就一直是新的那個，舊的不會再拿回來。
    clock += 16000;
    const before = (await seat('switcher')).seat;
    await post(url, 'api/join', { seat: before, token: 'realperson', grade: '三年級' });
    const after = (await seat('switcher')).seat;
    assert.notEqual(after, before);
    boss.game.players.delete(before);
    assert.equal((await seat('switcher')).seat, after);
    assert.equal((await seat('nextone01')).seat, before, '舊座號馬上可以給別台');
    // 自動試打選的等級不記下來。
    const teacher = async (name, body) => JSON.parse((await post(url, `api/teacher/${name}`, body)).text);
    const setting = { bots: 0, speed: 'normal', level: 5, scale: 'normal', style: Object.keys(STYLES)[0], tension: Object.keys(TENSIONS)[0] };
    await post(url, 'api/join', { seat: '30120', token: 'someone00', grade: '三年級' });
    boss.game.players.get('30120').online = true;
    assert.equal((await teacher('start', { round: boss.game.round, ...setting })).ok, true);
    assert.equal(boss.game.level, 5);
    await teacher('end', { round: boss.game.round });
    await teacher('again', { round: boss.game.round });
    // 別班座號坐滿時也算滿，不再發新的。
    clock += 16000;
    for (let i = 0; i < RULES.MAX_PLAYERS; i += 1) {
      await post(url, 'api/join', { seat: String(50101 + i), token: `other${i}abc`, grade: '五年級' });
    }
    assert.equal((await seat('toolate01')).ok, false);
  } finally { await boss.close(); }
});

test('自動試打的座號：隨機來要、進場、斷線、換人很多次，都不會兩台拿到同一個，也不會發超過名額', async () => {
  let clock = 0, number = 7;
  const random = most => (number = number * 48271 % 2147483647) % most;
  const boss = await createBossServer({ port: 0, mode: 'class', auto: true, now: () => clock, rules: { MAX_PLAYERS: 6 } });
  const { url, game } = boss;
  const call = async (name, body) => JSON.parse((await post(url, `api/${name}`, body)).text);
  try {
    // 先放兩個別班的人，座號不在自動發的範圍內。
    for (const seat of ['50101', '50102']) await call('join', { seat, token: `real${seat}`, grade: '五年級' });
    const given = new Map(); // 座號 → { token, at }
    for (let step = 0; step < 400; step += 1) {
      for (const seat of ['50101', '50102']) Object.assign(game.players.get(seat) ?? {}, { online: true });
      const token = `computer${random(9)}`;
      const { ok, seat } = await call('auto', { token });
      if (ok) {
        const last = given.get(seat), player = game.players.get(seat);
        assert.ok(!last || last.token === token || clock - last.at >= 15000, `第 ${step} 步：${seat} 還留給別台`);
        assert.ok(!player?.online || player.token === token, `第 ${step} 步：${seat} 有人在用`);
        given.set(seat, { token, at: clock });
        const busy = new Set([...[...game.players.values()].filter(one => one.online).map(one => one.seat),
          ...[...given].filter(([, one]) => clock - one.at < 15000).map(([one]) => one)]);
        assert.ok(busy.size <= 6, `第 ${step} 步：發了 ${busy.size} 個`);
        assert.equal((await call('auto', { token })).seat, seat, '重問拿同一個');
        if (random(3)) {
          assert.equal((await call('join', { seat, token, grade: '三年級' })).ok, true, `第 ${step} 步：拿到座號就要進得去`);
          game.players.get(seat).online = true;
        }
      }
      const online = [...game.players.values()].filter(one => one.online && one.seat.startsWith('301'));
      if (online.length && random(2)) Object.assign(online[random(online.length)], { online: false, offlineAt: clock });
      clock += random(6000);
    }
    assert.ok(given.size > 3);
  } finally { await boss.close(); }
});
