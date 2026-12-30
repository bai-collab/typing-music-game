// 選學生電腦要連的網路位址。做法和 connection-test 相同：自動挑，有好幾個就問老師，選過就記住。
import fs from 'node:fs';
import net from 'node:net';

const EXCLUDED = [
  p => p[0] === 0 || p[0] === 127 || p[0] >= 224, p => p[0] === 169 && p[1] === 254,
  p => p[0] === 100 && p[1] >= 64 && p[1] <= 127, p => p[0] === 192 && p[1] === 0 && (p[2] === 0 || p[2] === 2),
  p => p[0] === 198 && (p[1] === 18 || p[1] === 19), p => p[0] === 198 && p[1] === 51 && p[2] === 100,
  p => p[0] === 203 && p[1] === 0 && p[2] === 113,
];
const VIRTUAL = ['vethernet', 'wsl', 'vmware', 'virtualbox', 'hyper-v', 'loopback', 'bluetooth', 'tailscale', 'zerotier', 'tun', 'tap', 'vpn'];

function addressKind(address) {
  if (!net.isIPv4(address)) return 'excluded';
  const p = address.split('.').map(Number);
  if (EXCLUDED.some(test => test(p))) return 'excluded';
  return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) ? 'private' : 'public';
}

function listCandidates(interfaces) {
  const all = [];
  for (const [name, list] of Object.entries(interfaces)) for (const item of list ?? []) {
    const kind = addressKind(item.address);
    if (item.internal || kind === 'excluded' || all.some(other => other.address === item.address)) continue;
    all.push({ name, address: item.address, kind, virtual: VIRTUAL.some(word => name.toLowerCase().includes(word)) });
  }
  // 平常不列虛擬網卡；只剩虛擬網卡時還是列出來讓老師選。
  const real = all.filter(item => !item.virtual);
  return real.length ? real : all;
}

// 回傳 { address, name, remember }，或 { error }。ask 是 null 代表這個視窗不能詢問；wanted 是測試時直接指定的位址。
export async function chooseAddress({ interfaces, remembered = null, wanted = '', ask = null, log = () => {} }) {
  const list = listCandidates(interfaces);
  if (wanted) return list.find(item => item.address === wanted) ?? { error: '這台電腦沒有 BOSS_IP 指定的位址。' };
  if (!list.length) return { error: '這台電腦現在沒有連上網路。請先接上教室的網路，再雙擊一次。\n只想在這台電腦上試玩，請改用 start-boss-trial.cmd。' };
  const known = remembered && list.find(item => item.address === remembered.address && item.name === remembered.name);
  if (known) return known;
  if (list.length === 1 && list[0].kind === 'private' && !list[0].virtual) return list[0];
  if (!ask) return { error: '需要老師選網路位址，請用雙擊 start-boss.cmd 的方式啟動。' };
  if (list.length === 1) {
    const [only] = list;
    const answer = await ask(`找到這台電腦的位址 ${only.address}（${only.name}）。\n現在是在教室、用學校的網路嗎？是的話按 Y 再按 Enter，不是按 N：`);
    return /^\s*y(es)?\s*$/i.test(answer ?? '') ? { ...only, remember: true } : { error: '沒有確認位址，先不啟動。要再試就重新雙擊。' };
  }
  log('這台電腦有好幾個網路位址，請選教室用的那一個：');
  list.forEach((item, i) => log(`  ${i + 1}. ${item.address}（${item.name}）`));
  for (let i = 0; i < 5; i += 1) {
    const answer = await ask(`請輸入號碼 1 到 ${list.length}，再按 Enter：`);
    if (answer === null) break;
    const chosen = /^\s*\d{1,2}\s*$/.test(answer) && list[Number(answer) - 1];
    if (chosen) return { ...chosen, remember: true };
  }
  return { error: '沒有選到位址，先不啟動。要再試就重新雙擊。' };
}

export function readRemembered(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return typeof value?.address === 'string' && typeof value.name === 'string' ? value : null;
  } catch { return null; }
}
