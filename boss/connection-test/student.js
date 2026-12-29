import {startTest, judge, secondsText} from './shared.mjs';

const $ = id => document.getElementById(id);
const config = JSON.parse($('config').textContent);
const here = Number(location.port);
const open = config.ports.filter(p => p.open).map(p => p.port);
const ports = [here, ...open.filter(p => p !== here)];
const names = {sse: '一直連著', poll: '每秒問一次（備用）'};
const minutes = config.seconds % 60 ? `${config.seconds} 秒` : `${config.seconds / 60} 分鐘`;

// 隨機代號只讓教師電腦認得是同一台；關掉分頁就消失。
const store = {get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* 不能存就每次當新的一台 */ } }};
let id = store.get('conntest-id');
if (!/^[0-9a-f]{16}$/.test(id || '')) {
    id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
    store.set('conntest-id', id);
}
const run = Math.min(9999, (Number(store.get('conntest-run')) || 0) + 1);
store.set('conntest-run', String(run));

function openStream(url, {onEvent, onClose}) {
    const source = new EventSource(url);
    for (const type of ['hello', 'beat', 'echo']) source.addEventListener(type, event => onEvent(type, event.data));
    source.onerror = () => { source.close(); onClose(); };
    return source;
}

const rows = new Map();
const add = (parent, tag, className, text = '') => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    parent.append(el);
    return el;
};
for (const {port, open: isOpen} of config.ports) {
    const box = add($('ports'), 'section', 'port');
    add(box, 'h2', '', `連接埠 ${port}${port === here ? '（你現在開的網址）' : ''}`);
    if (!isOpen) { add(box, 'div', 'row', '這次沒測：教師電腦現在不能用這個埠。'); continue; }
    for (const kind of ['sse', 'poll']) {
        const row = add(box, 'div', 'row', names[kind]);
        rows.set(`${port}${kind}`, {verdict: add(row, 'b', ''), num: add(row, 'span', 'num')});
    }
}

function show(kind, head, sub) { $('box').className = kind; $('head').textContent = head; $('sub').textContent = sub; }
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function render(s) {
    $('who').textContent = s.no ? `（${s.no} 號測試電腦）` : '';
    const verdicts = s.channels.map(c => ({...c, verdict: judge(c, config)}));
    for (const c of verdicts) {
        const row = rows.get(c.port + c.kind), code = c.verdict.code;
        row.verdict.textContent = c.verdict.text;
        row.verdict.className = code === 'pass' ? 'pass' : ['never', 'drop', 'slow', 'short'].includes(code) ? 'fail' : '';
        row.num.textContent = c.ok ? `一般 ${secondsText(c.med)}，最慢 ${secondsText(c.max)}，斷線 ${c.drops} 次，` +
            `漏收 ${c.lost} 則，連續 ${Math.floor(c.keep / 1000)} 秒` : '';
    }
    const notes = [];
    if (s.hiddenCount) notes.push(`這個網頁曾被切到後面 ${s.hiddenCount} 次，共 ${Math.round(s.hiddenMs / 1000)} 秒，數字可能不準。`);
    if (s.stalls) notes.push(`這台電腦曾停頓 ${s.stalls} 次，數字可能不準。`);
    $('warn').hidden = !notes.length;
    $('warn').textContent = notes.join('');

    const sse = verdicts.filter(c => c.kind === 'sse');
    if (s.why === 'replaced') return show('', '這頁停了', '同一台電腦已經重新開始測試，請看新的那一頁。');
    if (s.done) {
        const pass = sse.find(c => c.verdict.code === 'pass');
        $('tip').textContent = s.delivered ? '結果已經送到教師電腦，可以關掉這個網頁了。' :
            '結果還沒送到教師電腦，請先不要關，並把這個畫面拍下來。';
        if (pass) return show('good', '測完了：連得上', `連續 ${minutes}沒有斷，消息最慢 ${secondsText(pass.max)}`);
        if (sse.every(c => c.verdict.code === 'never')) return show('bad', '測完了：連不上', '請把這個畫面拍給老師看');
        return show('bad', '測完了：有問題', `${sse.find(c => c.verdict.code !== 'never').verdict.text}。請把這個畫面拍給老師看`);
    }
    const live = sse.find(c => c.ok);
    const left = `還要測 ${clock(s.left)}`;
    if (s.up) return show('good', '連得上', `測試中，${left}${live ? `　消息約 ${secondsText(live.med)}到` : ''}`);
    if (sse.some(c => c.st === 'run')) return show('bad', '斷線了', `正在重新連線，${left}`);
    if (s.age < 10000) return show('', '測試中', '正在連教師電腦…');
    show('bad', '連不上', `還在繼續試，${left}`);
}

const test = startTest({host: location.hostname, ports, seconds: config.seconds, tickMs: config.tickMs, id, run, openStream,
    onUpdate: render});
const visibility = () => test.setHidden(document.visibilityState === 'hidden');
document.addEventListener('visibilitychange', visibility);
visibility();
