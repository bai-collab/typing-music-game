// 教師電腦和學生網頁共用：量連線的程式，以及「通不通」的判定標準。不用 Node.js 專屬功能。
export const LIMIT_MS = 1000;        // 消息要在 1 秒內到
export const IN_TIME_RATIO = 0.95;   // 95% 的消息要準時
export const MIN_SAMPLE_RATIO = 0.8; // 樣本太少（例如電腦睡著）不算測滿
const LOST_MS = 5000;     // 超過 5 秒沒回來，算漏收
const CONNECT_MS = 8000;  // 連線等這麼久還沒好，就放掉重試
const SILENT_MS = 6000;   // 教師電腦每 2 秒送一次訊號，這麼久沒聽到算斷線
const RETRY_MS = 1000;

/** 判定一條連線。只有測滿、沒斷過、樣本夠、95% 準時，才是 pass。 */
export function judge(ch, {seconds, tickMs}) {
    if (ch.st === 'never') return {code: 'never', text: '不通，連不上'};
    if (ch.st === 'wait') return {code: 'wait', text: '還沒連上'};
    if (ch.st !== 'end') return {code: 'run', text: ch.drops ? '測試中，斷過線' : '測試中'};
    if (ch.drops) return {code: 'drop', text: '不穩，斷過線'};
    const total = ch.ok + ch.lost + ch.skip;
    if (ch.keep < seconds * 1000 || total < MIN_SAMPLE_RATIO * seconds * 1000 / tickMs) return {code: 'short', text: '沒測滿'};
    if (ch.in1 < IN_TIME_RATIO * total) return {code: 'slow', text: '太慢'};
    return {code: 'pass', text: '通'};
}

/** 一律進位到百分之一秒，不把慢的說成快的。 */
export const secondsText = ms => `${(Math.max(1, Math.ceil(ms / 10)) / 100).toFixed(2)} 秒`;

const percentile = (sorted, p) => sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] : 0;

class Channel {
    constructor(test, port, kind) {
        Object.assign(this, {test, port, kind, st: 'wait', samples: [], lost: 0, skip: 0, drops: 0, keep: 0,
            first: null, since: null, up: false, full: false, n: 0, pending: new Map()});
    }
    connected(now) {
        if (this.up || this.full || this.st === 'never') return;
        if (this.first === null) { this.first = now; this.st = 'run'; }
        this.up = true;
        this.since = now;
    }
    down(now) {
        if (!this.up) return;
        this.up = false;
        if (this.full) return;
        this.drops++;
        this.keep = Math.max(this.keep, now - this.since);
    }
    /** 時間到了沒：滿了就把「連續維持多久」定下來，之後收尾造成的關閉不算斷線。 */
    tick(now) {
        const {duration, startedAt} = this.test;
        if (this.first === null) {
            if (now - startedAt >= duration) { this.st = 'never'; this.close(); }
            return;
        }
        if (!this.full && now - this.first >= duration) {
            if (this.up) this.keep = Math.max(this.keep, now - this.since);
            this.full = true;
        }
    }
    get over() { return this.st === 'never' || this.st === 'end'; }
    result(now) {
        const sorted = [...this.samples].sort((a, b) => a - b);
        const keep = this.up && !this.full ? Math.max(this.keep, now - this.since) : this.keep;
        return {port: this.port, kind: this.kind, st: this.st, ok: sorted.length,
            in1: sorted.filter(ms => ms <= LIMIT_MS).length, lost: this.lostCount(now), skip: this.skip,
            med: Math.round(percentile(sorted, 0.5)), p95: Math.round(percentile(sorted, 0.95)),
            max: Math.round(sorted.at(-1) ?? 0), drops: this.drops, keep: Math.floor(keep)};
    }
}

/** 一直開著的連線：送出編號，等教師電腦從這條連線送回來。 */
class SseChannel extends Channel {
    constructor(test, port) { super(test, port, 'sse'); this.stream = null; this.retryAt = 0; }
    lostCount(now) { return [...this.pending.values()].filter(at => now - at > LOST_MS).length; }
    open(now) {
        this.deadline = now + CONNECT_MS;
        const mine = {};
        this.current = mine;
        const fresh = fn => (...args) => { if (this.current === mine) fn(performance.now(), ...args); };
        this.stream = this.test.openStream(this.test.url(this.port, '/api/events'), {
            onEvent: fresh((at, type, data) => {
                this.lastHeard = at;
                if (type === 'hello') this.connected(at);
                if (type === 'echo') {
                    const sent = this.pending.get(Number(data));
                    if (sent !== undefined) { this.pending.delete(Number(data)); this.samples.push(at - sent); }
                }
            }),
            onClose: fresh(at => this.drop(at))
        });
    }
    drop(now) { this.down(now); this.close(); this.retryAt = now + RETRY_MS; }
    close() { this.current = null; this.stream?.close(); this.stream = null; }
    tick(now, stalled) {
        super.tick(now);
        if (this.over) return;
        if (this.full) {
            if ([...this.pending.values()].every(at => now - at > LOST_MS)) { this.close(); this.st = 'end'; }
            return;
        }
        if (stalled) this.lastHeard = now; // 這台電腦自己停頓過，先給它機會讀完積著的消息
        if (this.up && now - this.lastHeard > SILENT_MS) this.drop(now);
        if (!this.up && this.stream && now > this.deadline) this.drop(now);
        if (!this.stream && now >= this.retryAt) this.open(now);
        if (!this.up) return;
        if ([...this.pending.values()].filter(at => now - at <= LOST_MS).length >= 3) { this.skip++; return; }
        const n = ++this.n;
        this.pending.set(n, now);
        this.test.request(this.port, '/api/echo', {n}).catch(() => {}); // 沒送到的，會在 5 秒後算成漏收
    }
}

/** 備用方式：每秒問一次，量一問一答的來回時間。 */
class PollChannel extends Channel {
    constructor(test, port) { super(test, port, 'poll'); this.busy = false; }
    lostCount() { return this.lost; }
    close() { this.abort?.abort(); }
    tick(now) {
        super.tick(now);
        if (this.over) return;
        if (this.full) { if (!this.busy) this.st = 'end'; return; }
        if (this.busy) { if (this.first !== null) this.skip++; return; }
        this.busy = true;
        this.abort = new AbortController();
        this.test.request(this.port, '/api/poll', null, {n: ++this.n}, this.abort).then(() => {
            const at = performance.now();
            this.connected(at);
            if (this.first !== null) this.samples.push(at - now);
        }, () => {
            if (this.first !== null) { this.lost++; this.down(performance.now()); }
        }).finally(() => { this.busy = false; });
    }
}

/**
 * 跑一次測試。openStream 由呼叫端提供（網頁用 EventSource，自動測試用 Node 的 fetch）。
 * 每個埠兩種方式都測；從各自第一次連上開始算滿時間，一直連不上的試滿一輪就放棄。
 */
export function startTest({host, ports, reportPorts = ports, seconds, tickMs, id, run, openStream, fetchFn = fetch,
    headers = {}, onUpdate = () => {}}) {
    const test = {
        duration: seconds * 1000, startedAt: performance.now(), openStream,
        url: (port, path, extra = {}) => `http://${host}:${port}${path}?${new URLSearchParams({c: id, r: run, ...extra})}`,
        async request(port, path, body, extra, abort = new AbortController()) {
            const timer = setTimeout(() => abort.abort(), LOST_MS);
            try {
                const res = await fetchFn(test.url(port, path, extra), {signal: abort.signal, cache: 'no-store',
                    ...(body ? {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: JSON.stringify(body)} :
                        {headers})});
                const data = await res.json();
                if (!res.ok) throw Object.assign(new Error('HTTP'), {status: res.status});
                return data;
            } finally { clearTimeout(timer); }
        }
    };
    const channels = ports.flatMap(port => [new SseChannel(test, port), new PollChannel(test, port)]);
    let seq = 0, last = test.startedAt, stalls = 0, hiddenCount = 0, hiddenAt = null, hiddenMs = 0;
    let done = false, reporting = false, nextReport = 0, stopped = false, delivered = false, no = 0, finish;
    const finished = new Promise(resolve => { finish = resolve; });
    const state = () => {
        const now = performance.now();
        const left = Math.max(0, ...channels.filter(c => !c.over)
            .map(c => test.duration - (now - (c.first ?? test.startedAt))));
        return {done, delivered, no, left: done ? 0 : Math.ceil(left / 1000), age: now - test.startedAt, stalls, hiddenCount,
            hiddenMs: Math.round(hiddenMs + (hiddenAt === null ? 0 : now - hiddenAt)),
            up: channels.some(c => c.kind === 'sse' && c.up), channels: channels.map(c => c.result(now))};
    };
    const report = async () => {
        if (reporting) return;
        reporting = true;
        nextReport = performance.now() + Math.min(2000, tickMs * 4);
        const s = state();
        const body = {seq: ++seq, done: s.done, left: s.left, stalls: s.stalls, hiddenCount: s.hiddenCount,
            hiddenMs: s.hiddenMs, channels: s.channels};
        // 先回報給打開網頁的那個埠；不行再換另一個，這樣被擋住的埠也能讓老師看到。
        for (const port of reportPorts) {
            try {
                ({no} = await test.request(port, '/api/report', body));
                if (s.done) delivered = true;
                break;
            } catch (error) { if (error.status === 409) { stop('replaced'); break; } }
        }
        reporting = false;
    };
    const stop = why => {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        for (const c of channels) c.close();
        onUpdate({...state(), why});
        finish({...state(), why});
    };
    const timer = setInterval(() => {
        const now = performance.now(), stalled = now - last > tickMs + 3000;
        last = now;
        if (stalled) stalls++;
        for (const c of channels) c.tick(now, stalled);
        done = channels.every(c => c.over);
        if (delivered) return stop('done');
        if (now >= nextReport) report();
        onUpdate(state());
    }, tickMs);
    return {finished, state, stop, setHidden(hidden) {
        const now = performance.now();
        if (hidden && hiddenAt === null) { hiddenAt = now; hiddenCount++; }
        if (!hidden && hiddenAt !== null) { hiddenMs += now - hiddenAt; hiddenAt = null; }
    }};
}
