// 教室連線測試：教師電腦開的小服務。只用 Node.js 內建功能，不問姓名座號；只把老師選的網路位址記在 address.local.json。
// 自動測試與本機試跑用的環境變數：CONNTEST_LOCAL=1（只綁 127.0.0.1）、CONNTEST_SECONDS（縮短時間）、
// CONNTEST_EXIT_SECONDS（過幾秒自己結束）、CONNTEST_IP（直接指定位址，不詢問）。
import http from 'node:http';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import {fileURLToPath} from 'node:url';
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {judge, secondsText} from './shared.mjs';

const folder = path.dirname(fileURLToPath(import.meta.url));
const PORTS = [8620, 8612];
const FULL_SECONDS = 180;
const MAX_BODY = 4096, MAX_COMPUTERS = 40, MAX_RUNS = 3, MAX_STREAMS = 100, MAX_CONNECTIONS = 300;
const BEAT_MS = 2000, GONE_MS = 10000, NO_ONE_MS = 60000;

// ---- 選網路位址 ----
const EXCLUDED = [
    p => p[0] === 0 || p[0] === 127 || p[0] >= 224, p => p[0] === 169 && p[1] === 254,
    p => p[0] === 100 && p[1] >= 64 && p[1] <= 127, p => p[0] === 192 && p[1] === 0 && (p[2] === 0 || p[2] === 2),
    p => p[0] === 198 && (p[1] === 18 || p[1] === 19), p => p[0] === 198 && p[1] === 51 && p[2] === 100,
    p => p[0] === 203 && p[1] === 0 && p[2] === 113
];
const VIRTUAL = ['vethernet', 'wsl', 'vmware', 'virtualbox', 'hyper-v', 'loopback', 'bluetooth', 'tailscale', 'zerotier', 'tun', 'tap', 'vpn'];

export function addressKind(address) {
    if (net.isIPv4(address) === false) return 'excluded';
    const p = address.split('.').map(Number);
    if (EXCLUDED.some(test => test(p))) return 'excluded';
    return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) ? 'private' : 'public';
}

export function listCandidates(interfaces) {
    const all = [];
    for (const [name, list] of Object.entries(interfaces)) for (const item of list || []) {
        const kind = addressKind(item.address);
        if (item.internal || kind === 'excluded' || all.some(c => c.address === item.address)) continue;
        all.push({name, address: item.address, kind, virtual: VIRTUAL.some(v => name.toLowerCase().includes(v))});
    }
    // 平常不列虛擬網卡；但如果只剩虛擬網卡，就列出來讓老師選，免得白跑一趟。
    const real = all.filter(c => !c.virtual);
    return real.length ? real : all;
}

/** 回傳選到的候選，或 {error}。ask 是 null 代表不能詢問。 */
export async function chooseAddress({interfaces, remembered = null, wanted = '', ask = null, log = () => {}}) {
    const list = listCandidates(interfaces);
    if (wanted) return list.find(c => c.address === wanted) ?? {error: '這台電腦沒有 CONNTEST_IP 指定的位址。'};
    if (!list.length) return {error: '這台電腦現在沒有連上網路。請先接上教室的網路，再雙擊一次。'};
    const known = remembered && list.find(c => c.address === remembered.address && c.name === remembered.interfaceName);
    if (known) return known;
    if (list.length === 1 && list[0].kind === 'private' && !list[0].virtual) return list[0];
    if (!ask) return {error: '需要老師選網路位址，請用雙擊 start-test.cmd 的方式啟動。'};
    if (list.length === 1) {
        const [only] = list;
        const answer = await ask(`找到這台電腦的位址 ${only.address}（${only.name}）。\n現在是在教室、用學校的網路嗎？是的話按 Y 再按 Enter，不是按 N：`);
        return /^\s*y(es)?\s*$/i.test(answer ?? '') ? {...only, remember: true} : {error: '沒有確認位址，先不啟動。要再試就重新雙擊。'};
    }
    log('這台電腦有好幾個網路位址，請選教室用的那一個：');
    list.forEach((c, i) => log(`  ${i + 1}. ${c.address}（${c.name}）`));
    for (let i = 0; i < 5; i++) {
        const answer = await ask(`請輸入號碼 1 到 ${list.length}，再按 Enter：`);
        if (answer === null) break;
        const chosen = /^\s*\d{1,2}\s*$/.test(answer) && list[Number(answer) - 1];
        if (chosen) return {...chosen, remember: true};
    }
    return {error: '沒有選到位址，先不啟動。要再試就重新雙擊。'};
}

// ---- 服務 ----
const TYPES = {'.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8'};
const FILES = new Map([['/', 'student.html'], ['/student.js', 'student.js'], ['/shared.mjs', 'shared.mjs']]);
const API = {'/api/events': 'GET', '/api/poll': 'GET', '/api/echo': 'POST', '/api/report': 'POST'};
const integer = (value, max, min = 0) => Number.isSafeInteger(value) && value >= min && value <= max;
const fail = (status, message) => Object.assign(new Error(message), {status});

const portBusy = (port, address) => new Promise(resolve => {
    const socket = net.connect({port, host: address});
    const end = busy => { socket.destroy(); resolve(busy); };
    socket.setTimeout(1500, () => end(false));
    socket.once('connect', () => end(true)).once('error', () => end(false));
});

async function readJson(req) {
    if (!/^application\/json(;|$)/i.test(req.headers['content-type'] || '')) throw fail(415, '格式不對');
    if (Number(req.headers['content-length']) > MAX_BODY) throw fail(413, '內容太大');
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) throw fail(413, '內容太大');
        chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400, '格式不對'); }
}

/** 只收固定欄位、固定範圍的數字，其他一律拒絕。 */
function checkReport(body, ports) {
    const okChannel = c => c && ports.includes(c.port) && ['sse', 'poll'].includes(c.kind) &&
        ['wait', 'run', 'end', 'never'].includes(c.st) &&
        ['ok', 'in1', 'lost', 'skip', 'med', 'p95', 'max', 'drops', 'keep'].every(k => integer(c[k], 1e7)) && c.in1 <= c.ok;
    if (!body || typeof body !== 'object' || !integer(body.seq, 1e7, 1) || typeof body.done !== 'boolean' ||
        !['left', 'stalls', 'hiddenCount', 'hiddenMs'].every(k => integer(body[k], 1e8)) ||
        !Array.isArray(body.channels) || body.channels.length !== ports.length * 2 || !body.channels.every(okChannel) ||
        new Set(body.channels.map(c => c.port + c.kind)).size !== ports.length * 2) throw fail(400, '格式不對');
    if (body.done && !body.channels.every(c => ['end', 'never'].includes(c.st))) throw fail(400, '格式不對');
    const {seq, done, left, stalls, hiddenCount, hiddenMs} = body;
    return {seq, done, left, stalls, hiddenCount, hiddenMs, channels: body.channels.map(
        ({port, kind, st, ok, in1, lost, skip, med, p95, max, drops, keep}) =>
            ({port, kind, st, ok, in1, lost, skip, med, p95, max, drops, keep}))};
}

export async function createConnTest({address, ports: wantedPorts = PORTS, seconds = FULL_SECONDS, tickMs = 1000, own = []}) {
    const computers = new Map(); // 隨機代號 -> {no, own, runs}
    const streams = new Map(); // 代號:次數:埠 -> 連線
    const servers = [], ports = [];
    let nextNo = 1, pageOpened = 0;
    const openPorts = () => ports.filter(p => p.open).map(p => p.port);
    const seen = (run, port) => run.seen[port] ??= {echo: 0, poll: 0, keep: 0, since: null};

    function touch(query, req) {
        const id = query.get('c') ?? '', number = query.get('r') ?? '';
        if (!/^[0-9a-f]{16}$/.test(id) || !/^[1-9]\d{0,3}$/.test(number)) throw fail(400, '代號格式不對');
        let computer = computers.get(id);
        if (!computer) {
            if (computers.size >= MAX_COMPUTERS) {
                const old = [...computers].find(([, c]) => c.runs.every(r => !r.done && performance.now() - r.lastAt > GONE_MS));
                if (!old) throw fail(503, '測試的電腦太多了');
                computers.delete(old[0]);
            }
            const from = String(req.socket.remoteAddress).replace(/^::ffff:/, '');
            computers.set(id, computer = {id, no: nextNo++, own: own.includes(from), runs: []});
        }
        const n = Number(number);
        let run = computer.runs.at(-1);
        if (run && n < run.n) throw fail(409, '已經重新開始測試');
        if (!run || n > run.n) {
            for (const [key, res] of streams) if (key.startsWith(`${id}:`)) { streams.delete(key); res.end(); }
            computer.runs.push(run = {n, startedAt: performance.now(), seq: 0, done: false, report: null, seen: {}});
            if (computer.runs.length > MAX_RUNS) {
                const useless = computer.runs.findIndex(r => !r.done);
                computer.runs.splice(useless === computer.runs.length - 1 ? 0 : useless, 1);
            }
        }
        run.lastAt = performance.now();
        return {computer, run, key: `${id}:${n}`};
    }

    function openEvents(req, res, port, {run, key}) {
        const name = `${key}:${port}`, record = seen(run, port);
        const old = streams.get(name);
        if (!old && streams.size >= MAX_STREAMS) throw fail(503, '連線太多了');
        streams.set(name, res);
        old?.end();
        const since = record.since = performance.now();
        const closed = () => {
            record.keep = Math.max(record.keep, performance.now() - since);
            if (streams.get(name) === res) { streams.delete(name); record.since = null; }
        };
        res.once('close', closed);
        req.socket.setNoDelay(true);
        res.writeHead(200, {'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-store, no-transform',
            'X-Accel-Buffering': 'no'});
        send(res, 'hello', 0);
    }
    function send(res, type, data) {
        if (res.destroyed || res.writableEnded) return;
        if (res.writableLength > 65536) { res.destroy(); return; } // 對方一直不收，就放掉
        res.write(`event: ${type}\ndata: ${data}\n\n`);
    }

    function acceptReport(run, report) {
        if (run.done || report.seq <= run.seq) return; // 重送或晚到的舊回報，不影響結果
        // 學生網頁說測完還不夠，教師電腦自己的時鐘也要走滿。
        if (report.done && performance.now() - run.startedAt < seconds * 1000 * 0.97) throw fail(400, '還沒測滿');
        for (const c of report.channels) {
            const mine = seen(run, c.port);
            // 教師電腦這邊沒看到那麼多消息、或連線沒開那麼久，就把數字降到自己看到的。
            const keep = Math.max(mine.keep, mine.since === null ? 0 : performance.now() - mine.since);
            if (c.ok > mine[c.kind === 'sse' ? 'echo' : 'poll'] || (c.kind === 'sse' && keep < seconds * 1000 * 0.97)) {
                c.keep = Math.min(c.keep, Math.floor(seconds * 970));
            }
        }
        Object.assign(run, {seq: report.seq, done: report.done, report});
    }

    async function handle(req, res, port) {
        const hosts = openPorts().map(p => `${address}:${p}`);
        if (!hosts.includes(req.headers.host)) throw fail(403, '請用教師電腦視窗上的網址');
        const origin = req.headers.origin;
        const trusted = hosts.some(h => origin === `http://${h}`);
        if (origin !== undefined && !trusted) throw fail(403, '不接受這個來源');
        if (trusted) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
        let url;
        try { url = new URL(req.url, 'http://test.invalid'); } catch { throw fail(400, '網址格式不對'); }
        const {pathname, searchParams} = url, method = Object.hasOwn(API, pathname) ? API[pathname] : null;
        if (method) {
            if (req.method === 'OPTIONS') {
                res.writeHead(204, {'Access-Control-Allow-Methods': method, 'Access-Control-Allow-Headers': 'content-type',
                    'Access-Control-Max-Age': '7200'});
                return res.end();
            }
            if (req.method !== method) throw fail(405, '方法不對');
            const body = method === 'POST' ? await readJson(req) : null;
            const who = touch(searchParams, req);
            if (pathname === '/api/events') return openEvents(req, res, port, who);
            if (pathname === '/api/report') acceptReport(who.run, checkReport(body, openPorts()));
            if (pathname === '/api/poll') seen(who.run, port).poll++;
            if (pathname === '/api/echo') {
                if (!integer(body?.n, 1e6, 1)) throw fail(400, '格式不對');
                seen(who.run, port).echo++;
                const stream = streams.get(`${who.key}:${port}`);
                if (stream) send(stream, 'echo', body.n);
            }
            return json(res, 200, {ok: true, no: who.computer.no});
        }
        const file = FILES.get(pathname);
        if (!file) throw fail(404, '沒有這個頁面');
        if (req.method !== 'GET') throw fail(405, '方法不對');
        let text = fs.readFileSync(path.join(folder, file), 'utf8');
        if (pathname === '/') {
            pageOpened++;
            text = text.replace('__CONFIG__', () => JSON.stringify({ports: ports.map(p => ({port: p.port, open: p.open})), seconds, tickMs}));
        }
        res.writeHead(200, {'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-store',
            'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src ${hosts.map(h => `http://${h}`).join(' ')}`});
        res.end(text);
    }
    function json(res, status, data) {
        res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
        res.end(JSON.stringify(data));
    }

    for (const wanted of wantedPorts) {
        const server = http.createServer({requestTimeout: 15000, headersTimeout: 10000}, (req, res) => {
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.on('error', () => {});
            handle(req, res, server.address()?.port).catch(error => {
                if (res.headersSent || res.destroyed) return res.destroy();
                if (!req.complete) res.setHeader('Connection', 'close'); // 沒讀完的內容不再讀
                json(res, error.status ?? 500, {error: error.status ? error.message : '測試程式處理失敗'});
            });
        });
        server.maxConnections = MAX_CONNECTIONS;
        server.on('clientError', (error, socket) => socket.destroy());
        // Windows 有時容許兩個程式同時綁同一個埠，所以先試連一次，確認沒人在用。
        const busy = wanted !== 0 && await portBusy(wanted, address);
        const open = !busy && await new Promise(resolve => {
            server.once('error', () => resolve(false));
            server.listen(wanted, address, () => resolve(true));
        });
        server.on('error', () => {});
        if (open) servers.push(server);
        ports.push({port: open ? server.address().port : wanted, open});
    }
    const beat = setInterval(() => { for (const res of streams.values()) send(res, 'beat', 0); }, BEAT_MS);

    return {
        ports, seconds, tickMs,
        snapshot() {
            const now = performance.now();
            return {ports, seconds, tickMs, pageOpened, computers: [...computers.values()].map(c => {
                const run = c.runs.findLast(r => r.done) ?? c.runs.at(-1);
                return {no: c.no, own: c.own, done: run.done, gone: !run.done && now - run.lastAt > GONE_MS, report: run.report};
            })};
        },
        dropStreams(port) {
            for (const [key, res] of streams) if (!port || key.endsWith(`:${port}`)) res.destroy();
        },
        async close() {
            clearInterval(beat);
            for (const s of servers) { s.closeAllConnections(); await new Promise(resolve => s.close(resolve)); }
        }
    };
}

// ---- 教師視窗的文字 ----
const NAMES = {sse: '一直連著', poll: '每秒問一次'};
const width = text => [...text].reduce((sum, ch) => sum + (ch.codePointAt(0) > 0x2e7f ? 2 : 1), 0);
const pad = (text, size) => text + ' '.repeat(Math.max(1, size - width(text)));

export function conclusion(snapshot, {local = false} = {}) {
    const others = snapshot.computers.filter(c => local || !c.own);
    const finished = others.filter(c => c.done);
    if (!finished.length) return {code: 'none', text: others.length ? '還沒有電腦測滿，還不能下結論。' : '還沒有學生電腦連進來。'};
    const passes = (c, port, kind) => c.report.channels.some(ch => ch.port === port && ch.kind === kind &&
        judge(ch, snapshot).code === 'pass');
    const good = kind => snapshot.ports.find(p => p.open && finished.every(c => passes(c, p.port, kind)))?.port;
    const port = good('sse');
    if (snapshot.seconds < FULL_SECONDS) return {code: 'trial', text: `這次只測 ${snapshot.seconds} 秒，不算正式結果。`};
    if (port && local) return {code: 'trial', text: '同一台電腦試跑通過，不代表教室的結果。'};
    if (port) return {code: 'pass', text: `可以做第二階段（連接埠 ${port}，測了 ${finished.length} 台電腦）。`};
    const spare = good('poll');
    return {code: 'fail', text: '請把這個畫面拍給 Claude 看。' + (spare ? `一直連著的方式不行，但備用方式可以（連接埠 ${spare}）。` : '')};
}

export function teacherScreen(snapshot, {address, local = false, waitedMs = 0}) {
    const lines = ['教室連線測試', ''];
    const urls = snapshot.ports.filter(p => p.open).map(p => `http://${address}:${p.port}/`);
    lines.push(`學生電腦請開：      ${urls[0]}`);
    if (urls[1]) lines.push(`打不開再改開這個：  ${urls[1]}`);
    for (const p of snapshot.ports) if (!p.open) lines.push(`連接埠 ${p.port} 現在不能用（可能有別的教學程式還開著），這次不測它。`);
    const time = snapshot.seconds % 60 ? `${snapshot.seconds} 秒` : `${snapshot.seconds / 60} 分鐘`;
    lines.push('', `1. 用一台學生電腦的 Chrome 或 Edge 打開上面的網址。`, `2. 讓那個網頁留在最前面，等 ${time}。`,
        '3. 測完後，把這個視窗拍照。', 'Windows 如果跳出防火牆視窗，請按「允許」。', '');
    // 視窗高度有限：最多列 6 台，數字細節優先給剛測完或正在測的。
    const shown = snapshot.computers.slice(-6);
    const detailed = new Set([...shown].sort((a, b) => (b.done - a.done) || (a.own - b.own) || (a.gone - b.gone)).slice(0, 2));
    if (snapshot.computers.length > shown.length) lines.push(`（前面還有 ${snapshot.computers.length - shown.length} 台，沒列出來）`);
    for (const c of shown) {
        const r = c.report;
        const status = c.done ? '測完了' : c.gone ? '沒測滿，網頁關掉了或斷線' : r ? `測試中，還剩 ${r.left} 秒` : '剛連上';
        const notes = [c.own && !local && '這是教師電腦自己，不算數', r?.hiddenCount && `曾切到別的畫面 ${r.hiddenCount} 次共 ${Math.round(r.hiddenMs / 1000)} 秒`,
            r?.stalls && `電腦曾停頓 ${r.stalls} 次`].filter(Boolean);
        lines.push(`${c.no} 號測試電腦：${status}${notes.length ? `（${notes.join('，')}）` : ''}`);
        if (!r || !detailed.has(c)) continue;
        for (const ch of r.channels) {
            const verdict = judge(ch, snapshot);
            const text = c.gone && ['run', 'wait'].includes(verdict.code) ? '沒測滿' : verdict.text;
            lines.push(`  ${ch.port} ${pad(NAMES[ch.kind], 12)}${pad(text, 16)}` + (ch.ok ?
                `一般 ${secondsText(ch.med)}，95% 在 ${secondsText(ch.p95)}以內，最慢 ${secondsText(ch.max)}，斷線 ${ch.drops} 次，漏收 ${ch.lost} 則` : ''));
        }
    }
    const result = conclusion(snapshot, {local});
    if (snapshot.computers.some(c => local || !c.own)) lines.push('');
    else if (waitedMs > NO_ONE_MS) {
        lines.push(snapshot.pageOpened && !snapshot.computers.length ? '有電腦打開網頁，但測試沒有開始。請換 Chrome 或 Edge 再開一次。' :
            '等了一陣子，還沒有學生電腦連進來。請依序試：',
            urls[1] ? '  1. 學生電腦改開第二個網址。' : '  1. 確認學生電腦和這台電腦接在同一個網路，網址沒有打錯。', '  2. 找找有沒有被蓋住的防火牆視窗，按「允許」。',
            '  3. 都不行，就把學生電腦的錯誤畫面和這個視窗都拍給 Claude 看。', '');
    }
    lines.push(`結論：${result.text}`);
    return {text: lines.join('\n'), code: result.code, finished: snapshot.computers.filter(c => c.done).length};
}

// ---- 啟動 ----
const readRemembered = file => {
    try {
        const value = JSON.parse(fs.readFileSync(file, 'utf8'));
        return typeof value?.address === 'string' && typeof value.interfaceName === 'string' ? value : null;
    } catch { return null; }
};

async function main() {
    const env = process.env, local = env.CONNTEST_LOCAL === '1';
    const asked = Number(env.CONNTEST_SECONDS), seconds = integer(asked, 3600, 2) ? asked : FULL_SECONDS;
    const interfaces = os.networkInterfaces(), pinFile = path.join(folder, 'address.local.json');
    const ask = !process.stdin.isTTY ? null : async question => {
        const rl = readline.createInterface({input: process.stdin, output: process.stdout});
        try {
            return await new Promise(resolve => {
                rl.once('close', () => resolve(null));
                rl.question(question).then(resolve, () => resolve(null));
            });
        } finally { rl.close(); }
    };
    let address = '127.0.0.1';
    if (!local) {
        const chosen = await chooseAddress({interfaces, remembered: readRemembered(pinFile), wanted: env.CONNTEST_IP, ask, log: console.log});
        if (chosen.error) { console.log(chosen.error); process.exitCode = 1; return; }
        address = chosen.address;
        if (chosen.remember) {
            try { fs.writeFileSync(pinFile, JSON.stringify({address, interfaceName: chosen.name})); }
            catch { console.log('位址沒辦法記下來，下次會再問一次，不影響這次測試。'); }
        }
    }
    console.log('正在啟動…');
    const own = ['127.0.0.1', ...Object.values(interfaces).flat().map(item => item.address)];
    // 服務放在另一條執行緒：老師用滑鼠點選視窗文字時，Windows 會讓視窗輸出暫停，不能因此害連線看起來斷掉。
    const worker = new Worker(fileURLToPath(import.meta.url), {workerData: {connTest: true, address, seconds, own,
        tickMs: seconds < 30 ? 200 : 1000}});
    const startedAt = performance.now(), tty = process.stdout.isTTY;
    let last = null, printed = '', printedAt = 0, printedKey = '';
    const show = (force = false) => {
        if (!last) return;
        const screen = teacherScreen(last, {address, local, waitedMs: performance.now() - startedAt});
        if (tty) {
            if (screen.text === printed && !force) return;
            process.stdout.write(`\x1b[H\x1b[2J${screen.text}\n`);
        } else {
            const key = `${screen.code}${screen.finished}${last.computers.length}`;
            if (!force && key === printedKey && performance.now() - printedAt < 15000) return;
            printedKey = key;
            printedAt = performance.now();
            console.log(`${screen.text}\n${'-'.repeat(40)}`);
        }
        printed = screen.text;
    };
    const quit = () => { show(true); process.exit(0); };
    worker.on('message', snapshot => {
        if (!snapshot.ports.some(p => p.open)) {
            console.log(`連接埠 ${PORTS.join(' 和 ')} 都不能用，沒辦法測。可能有別的程式正在用，請先關掉其他教學程式的視窗，再雙擊一次。`);
            process.exit(1);
        }
        last = snapshot;
        show();
    });
    worker.on('error', () => { console.log('測試程式出錯停止了。請把這個畫面拍給 Claude 看。'); process.exit(1); });
    process.on('SIGINT', quit);
    const exitAfter = Number(env.CONNTEST_EXIT_SECONDS);
    if (exitAfter > 0) setTimeout(quit, exitAfter * 1000);
}

if (!isMainThread && workerData?.connTest) {
    const test = await createConnTest(workerData);
    const post = () => parentPort.postMessage(test.snapshot());
    post();
    setInterval(post, 1000);
} else if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
    await main();
}
