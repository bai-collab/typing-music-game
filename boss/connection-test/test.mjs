// 自動測試：node test.mjs。全部只綁 127.0.0.1、用臨時的連接埠。CONNTEST_SECONDS 可改每輪測幾秒（預設 3）。
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import {test} from 'node:test';
import {createConnTest, addressKind, listCandidates, chooseAddress, conclusion, teacherScreen} from './server.mjs';
import {startTest, judge} from './shared.mjs';

const address = '127.0.0.1', seconds = Number(process.env.CONNTEST_SECONDS) || 3, tickMs = 100;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let nextId = 1;
const newId = () => (nextId++).toString(16).padStart(16, '0');

async function withService(options, fn) {
    const service = await createConnTest({address, ports: [0, 0], seconds, tickMs, ...options});
    try { await fn(service, service.ports.map(p => p.port)); } finally { await service.close(); }
}

/** 用 Node 的 fetch 讀一直開著的連線，代替瀏覽器的 EventSource。 */
function openStream(url, {onEvent, onClose}) {
    const abort = new AbortController();
    (async () => {
        const res = await fetch(url, {signal: abort.signal});
        if (!res.ok) throw new Error('HTTP');
        let text = '';
        for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
            text += chunk;
            for (let end; (end = text.indexOf('\n\n')) >= 0; text = text.slice(end + 2)) {
                const [, type, data] = /^event: (\w+)\ndata: (.*)$/.exec(text.slice(0, end));
                onEvent(type, data);
            }
        }
    })().catch(() => {}).finally(() => onClose());
    return {close: () => abort.abort()};
}
const student = (ports, extra = {}) => startTest({host: address, ports, seconds, tickMs, id: newId(), run: 1, openStream, ...extra});
const codes = (channels, config = {seconds, tickMs}) => channels.map(c => judge(c, config).code);
const send = (port, path, body, headers = {}) => fetch(`http://${address}:${port}${path}`,
    {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: typeof body === 'string' ? body : JSON.stringify(body)});

test('兩個埠、兩種連線都通；沒測滿以前不說通過', () => withService({}, async (service, ports) => {
    const run = student(ports);
    await wait(seconds * 500);
    const halfway = service.snapshot();
    assert.deepEqual(codes(halfway.computers[0].report.channels), ['run', 'run', 'run', 'run']);
    assert.equal(conclusion(halfway, {local: true}).code, 'none');
    const end = await run.finished;
    assert.deepEqual(codes(end.channels), ['pass', 'pass', 'pass', 'pass']);
    const snapshot = service.snapshot();
    assert.deepEqual(codes(snapshot.computers[0].report.channels), ['pass', 'pass', 'pass', 'pass']);
    // 縮短時間的測試不能當正式結果；同樣的數字放到 180 秒的標準是沒測滿。
    assert.equal(conclusion(snapshot, {local: true}).code, 'trial');
    assert.equal(conclusion({...snapshot, seconds: 180, tickMs: 1000}, {local: true}).code, 'fail');
}));

test('一個埠被別的程式佔用，另一個照測，而且不動到那個程式', async () => {
    const other = http.createServer((req, res) => res.end('other')).listen(0, address);
    await new Promise(resolve => other.once('listening', resolve));
    const taken = other.address().port;
    try {
        await withService({ports: [taken, 0]}, async (service, [, free]) => {
            assert.deepEqual(service.ports.map(p => p.open), [false, true]);
            const end = await student([free]).finished;
            assert.deepEqual(codes(end.channels), ['pass', 'pass']);
            assert.equal(service.snapshot().computers[0].done, true);
            assert.match(teacherScreen(service.snapshot(), {address}).text, new RegExp(`連接埠 ${taken} 現在不能用`));
            assert.equal(await (await fetch(`http://${address}:${taken}/`)).text(), 'other');
        });
    } finally { other.closeAllConnections(); other.close(); }
});

test('強迫中斷會被算到，也會自己連回來，但不會判成通過', () => withService({}, async (service, ports) => {
    const run = student(ports);
    await wait(seconds * 400);
    service.dropStreams(ports[0]);
    const end = await run.finished;
    assert.equal(end.channels[0].drops, 1);
    assert.deepEqual(codes(end.channels), ['drop', 'pass', 'pass', 'pass']);
    assert.ok(end.channels[0].keep < seconds * 1000);
}));

test('連不上的埠判成連不上，結果仍從另一個埠送到老師那邊', () => withService({}, async (service, ports) => {
    const closed = net.createServer().listen(0, address);
    await new Promise(resolve => closed.once('listening', resolve));
    const dead = closed.address().port;
    await new Promise(resolve => closed.close(resolve));
    // 學生以為的第二個埠其實連不到：把那個埠的請求導到沒人聽的地方。
    const blocked = url => url.replace(`:${ports[0]}/`, `:${dead}/`);
    const end = await student(ports, {fetchFn: (url, options) => fetch(blocked(url), options),
        openStream: (url, handlers) => openStream(blocked(url), handlers)}).finished;
    assert.deepEqual(codes(end.channels), ['never', 'never', 'pass', 'pass']);
    assert.deepEqual(codes(service.snapshot().computers[0].report.channels), ['never', 'never', 'pass', 'pass']);
}));

test('被防火牆悶住、完全沒回應的埠，判成連不上，也不拖累另一個埠', () => withService({}, async (service, ports) => {
    const sockets = new Set(), mute = net.createServer(socket => { sockets.add(socket.on('error', () => {})); }).listen(0, address);
    await new Promise(resolve => mute.once('listening', resolve));
    const blocked = url => url.replace(`:${ports[1]}/`, `:${mute.address().port}/`);
    try {
        const end = await student(ports, {fetchFn: (url, options) => fetch(blocked(url), options),
            openStream: (url, handlers) => openStream(blocked(url), handlers)}).finished;
        assert.deepEqual(codes(end.channels), ['pass', 'pass', 'never', 'never']);
        assert.deepEqual(codes(service.snapshot().computers[0].report.channels), ['pass', 'pass', 'never', 'never']);
    } finally { for (const socket of sockets) socket.destroy(); mute.close(); }
}));

test('頁面中途關掉，服務照常，結果是沒測滿', () => withService({}, async (service, ports) => {
    const run = student(ports);
    await wait(500);
    run.stop('closed');
    await wait(200);
    const snapshot = service.snapshot();
    assert.equal(snapshot.computers[0].done, false);
    assert.equal(conclusion(snapshot, {local: true}).code, 'none');
    assert.equal((await fetch(`http://${address}:${ports[0]}/`)).status, 200);
}));

test('回報：重送和晚到不影響，太早說測完、格式錯誤、過大都被拒絕', () => withService({}, async (service, [a, b]) => {
    const query = `?c=${newId()}&r=1`, report = `/api/report${query}`;
    const channel = (port, kind, extra) => ({port, kind, st: 'end', ok: 500, in1: 500, lost: 0, skip: 0, med: 1, p95: 1, max: 1,
        drops: 0, keep: 999999, ...extra});
    const body = (seq, done, extra) => ({seq, done, left: 1, stalls: 0, hiddenCount: 0, hiddenMs: 0,
        channels: [a, b].flatMap(p => ['sse', 'poll'].map(k => channel(p, k, extra)))});
    const status = async (...args) => (await send(a, ...args)).status;
    assert.equal(await status(report, body(1, true)), 400);
    assert.equal(service.snapshot().computers[0].done, false);
    assert.equal(await status(report, body(5, false, {st: 'run', drops: 2})), 200);
    assert.equal(await status(report, body(5, false, {st: 'run', drops: 9})), 200);
    assert.equal(await status(report, body(4, false, {st: 'run', drops: 9})), 200);
    assert.equal(service.snapshot().computers[0].report.channels[0].drops, 2);
    // 時間到了才說測完，但教師電腦沒看到那些消息，也不能算通過。
    await wait(seconds * 1000);
    assert.equal(await status(report, body(6, true)), 200);
    assert.deepEqual(codes(service.snapshot().computers[0].report.channels), ['short', 'short', 'short', 'short']);

    assert.equal(await status(report, body(7, false, {med: '<b>x</b>'})), 400);
    assert.equal(await status(report, body(7, false, {ok: 1, in1: 2})), 400);
    assert.equal(await status(report, {}), 400);
    assert.equal(await status(report, 'null'), 400);
    assert.equal(await status(report, '{壞掉'), 400);
    assert.equal(await status(`/api/echo${query}`, {n: -1}), 400);
    assert.equal(await status(`/api/echo${query}`, 'null'), 400);
    assert.equal(await status('/api/echo?c=小明&r=1', {n: 1}), 400);
    assert.equal(await status(`/api/echo${query}`, {n: 1}, {'Content-Type': 'text/plain'}), 415);
    assert.equal(await status(`/api/echo${query}`, 'x'.repeat(5000)), 413);
    // 不先說長度、分段送的過大內容也要擋。
    const chunked = await new Promise((resolve, reject) => {
        const req = http.request({host: address, port: a, path: `/api/echo${query}`, method: 'POST',
            headers: {'Content-Type': 'application/json'}}, res => { res.resume(); resolve(res.statusCode); });
        req.on('error', reject);
        req.write('x'.repeat(3000));
        setTimeout(() => req.write('x'.repeat(3000)), 50);
    });
    assert.equal(chunked, 413);
}));

test('固定路由、跨埠許可、來源檢查', () => withService({}, async (service, [a, b]) => {
    const get = (path, options) => fetch(`http://${address}:${a}${path}`, options);
    for (const path of ['/server.mjs', '/address.local.json', '/start-test.cmd', '/api', '/api/x', '/toString', '/..%2fserver.mjs', '/student.html'])
        assert.equal((await get(path)).status, 404, path);
    for (const path of ['/', '/student.js', '/shared.mjs']) assert.equal((await get(path)).status, 200, path);
    assert.equal((await get('/api/echo')).status, 405);
    const query = `?c=${newId()}&r=1`, origin = `http://${address}:${b}`;
    const preflight = await get(`/api/echo${query}`, {method: 'OPTIONS', headers: {Origin: origin}});
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
    assert.equal(preflight.headers.get('access-control-allow-headers'), 'content-type');
    assert.equal((await get(`/api/poll${query}`, {headers: {Origin: origin}})).headers.get('access-control-allow-origin'), origin);
    const stranger = await get(`/api/poll${query}`, {headers: {Origin: 'http://example.com'}});
    assert.equal(stranger.status, 403);
    assert.equal(stranger.headers.get('access-control-allow-origin'), null);
    const wrongHost = await new Promise(resolve => http.get({host: address, port: a, path: '/', headers: {Host: 'example.com'}},
        res => { res.resume(); resolve(res.statusCode); }));
    assert.equal(wrongHost, 403);
}));

test('同時最多 40 台；重新整理是同一號，舊頁面停用', () => withService({}, async (service, [a]) => {
    const poll = async (id, run = 1) => (await fetch(`http://${address}:${a}/api/poll?c=${id}&r=${run}`)).status;
    const ids = Array.from({length: 41}, newId);
    for (const id of ids.slice(0, 40)) assert.equal(await poll(id), 200);
    assert.equal(await poll(ids[40]), 503);
    for (let run = 2; run < 9; run++) assert.equal(await poll(ids[0], run), 200);
    assert.equal(await poll(ids[0], 1), 409);
    assert.equal(service.snapshot().computers.length, 40);
}));

test('結論文字：只看學生電腦，標準照 180 秒', () => {
    const channel = (port, kind, extra = {}) => ({port, kind, st: 'end', ok: 180, in1: 180, lost: 0, skip: 0, med: 5, p95: 9, max: 30,
        drops: 0, keep: 180000, ...extra});
    const make = (extra = {}, own = false, pollExtra = {}) => ({ports: [8620, 8612].map(port => ({port, open: true})), seconds: 180, tickMs: 1000, pageOpened: 1,
        computers: [{no: 1, own, done: true, gone: false, report: {left: 0, stalls: 0, hiddenCount: 0, hiddenMs: 0, channels:
            [8620, 8612].flatMap(p => [channel(p, 'sse', extra), channel(p, 'poll', pollExtra)])}}]});
    assert.equal(conclusion(make()).code, 'pass');
    assert.equal(conclusion(make({}, true)).code, 'none', '教師電腦自己開網頁不算數');
    assert.equal(conclusion(make({in1: 171})).code, 'pass');
    for (const bad of [{drops: 1}, {in1: 170}, {ok: 170, in1: 170, lost: 10}, {ok: 100, in1: 100}, {keep: 179000}]) {
        assert.equal(conclusion(make(bad)).code, 'fail', JSON.stringify(bad));
        assert.match(conclusion(make(bad)).text, /拍給 Claude 看。一直連著的方式不行，但備用方式可以/);
    }
    assert.equal(conclusion(make({drops: 1}, false, {drops: 1})).text, '請把這個畫面拍給 Claude 看。');
    const empty = {...make(), computers: [], pageOpened: 0};
    assert.doesNotMatch(teacherScreen(empty, {address}).text, /等了一陣子/);
    assert.match(teacherScreen(empty, {address, waitedMs: 61000}).text, /等了一陣子/);
});

test('選網路位址', async () => {
    const card = address => [{address, family: 'IPv4', internal: false}];
    assert.deepEqual(['10.1.2.3', '172.31.0.1', ['192', '168', '1', '5'].join('.'), '11.22.33.44', '127.0.0.1', '169.254.1.1', '100.64.0.1', 'fe80::1'].map(addressKind),
        ['private', 'private', 'private', 'public', 'excluded', 'excluded', 'excluded', 'excluded']);
    const answers = (...list) => async () => list.shift() ?? null;
    const home = {乙太網路: card('10.0.0.5'), 'vEthernet (WSL)': card('172.20.0.1')};
    const school = {乙太網路: card('11.22.33.44')}, two = {乙太網路: card('11.22.33.44'), 'Wi-Fi': card('10.0.0.9')};
    assert.equal(listCandidates(home).length, 1);
    assert.equal((await chooseAddress({interfaces: home})).address, '10.0.0.5');
    assert.ok((await chooseAddress({interfaces: school})).error);
    assert.ok((await chooseAddress({interfaces: school, ask: answers('n')})).error);
    assert.equal((await chooseAddress({interfaces: school, ask: answers('Y')})).remember, true);
    assert.equal((await chooseAddress({interfaces: two, ask: answers('5', 'x', '2')})).address, '10.0.0.9');
    const remembered = {address: '11.22.33.44', interfaceName: '乙太網路'};
    assert.equal((await chooseAddress({interfaces: two, remembered})).address, '11.22.33.44');
    // 換了電腦或網路，記住的位址不在了，就重新問，不會卡住。
    assert.equal((await chooseAddress({interfaces: {乙太網路: card('11.22.9.9')}, remembered, ask: answers('y')})).address, '11.22.9.9');
    assert.equal((await chooseAddress({interfaces: {'vEthernet (外部)': card('10.0.0.7')}, ask: answers('y')})).address, '10.0.0.7');
    assert.ok((await chooseAddress({interfaces: {}})).error);
});
