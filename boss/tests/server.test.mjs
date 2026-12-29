import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBossServer, blankRecordUrl, addBoss } from '../server.mjs';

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
    for (const path of ['/index.html', '/', '/game.js', '/sprites/battle.js', '/boss/client.js']) {
      assert.equal((await rawGet(port, path)).status, 200, path);
    }
    for (const path of ['/README.md', '/google-sheet/Code.gs', '/boss/server.mjs', '/boss/rules.mjs', '/check-sprites.mjs',
      '/boss/connection-test/server.mjs', '/../../AGENTS.md', '/%2e%2e/%2e%2e/AGENTS.md', '/sprites/..%2frecord.js', '/start-boss.cmd', '/constructor']) {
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
    const start = { conn: a.conn, round: 1, bots: 3, speed: 'slow' };
    await Promise.all([post(url, 'api/start', start), post(url, 'api/start', start)]);
    await until(() => sb.state?.phase === 'playing');
    assert.equal(boss.game.players.size, 5);
    assert.equal(sb.state.bossMax, 600);

    const startedHp = boss.game.bossHp;
    const report = { conn: a.conn, round: 1, seq: 1, correct: 7, wrong: 0, recent: '1111111', done: 0, took: 0 };
    for (let i = 0; i < 10; i += 1) await post(url, 'api/report', report);
    // 假同學也在打，所以只算這個人自己的份。
    assert.equal(boss.game.players.get('30101').correct, 7);
    // 假同學的連線編號不能從外面冒用。
    const bot = [...boss.game.players.values()].find(p => p.bot);
    assert.equal(JSON.parse((await post(url, 'api/report', { ...report, conn: bot.conn, seq: 1000, correct: 999999 })).text).reason, 'unknown');
    assert.equal(boss.game.phase, 'playing');
    const others = [...boss.game.players.values()].filter(p => p.bot).reduce((sum, p) => sum + p.correct, 0);
    assert.equal(startedHp - boss.game.bossHp, 7 + others);

    assert.deepEqual(await join('30101', 'cccccccc'), { ok: false, reason: 'busy' }); // 原本那台還在線上

    // 重新整理：同一個分頁的代號馬上接得回來，舊連線收到通知。
    const again = await join('30101', 'aaaaaaaa');
    assert.equal(again.state.me.correct, 7);
    await until(() => sa.gone);
    assert.equal(JSON.parse((await post(url, 'api/report', { ...report, seq: 50, correct: 99 })).text).reason, 'unknown');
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
    await send('api/start', { conn: me.conn, round: 1, bots: 9, speed: 'fast' });
    await send('api/aimme', { conn: me.conn, round: 1 });
    await send('api/report', { conn: me.conn, round: 1, seq: 1, correct: 12, wrong: 1, recent: '1111111111110', done: 0, took: 0 });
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
