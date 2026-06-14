// 清理 new-places.json 的店名:
// 1. 去掉結尾 (...) /（...）括號註記
// 2. 去掉「- xxx 美食/午餐/晚餐/推薦/在地」這類 SEO 尾巴
// 3. 太長的名字保留前段(到「-」或「・」前)
// 4. 清完後再做一次 name dedup

import fs from 'fs/promises';

const arr = JSON.parse(await fs.readFile('scripts/new-places.json','utf8'));

const SEO_RE = /\s*[\-—–・|]\s*[^\-—–・]*?(美食|午餐|晚餐|推薦|在地|宜蘭|花蓮|台中|台南|高雄|嘉義|彰化|新竹).*$/;
const PAREN_END = /\s*[（(][^()（）]*[)）]\s*$/;
const HOURS_TAIL = /\s*-?\s*\d{1,2}[/-]\d{1,2}[~～]\d{1,2}[/-]\d{1,2}[號日]?休息?$/;
const CHAIN_TAIL = /^(.+?(?:店|館|分店|總店))\s+[^()（）]{8,}$/;

function clean(name) {
  let n = name.trim();
  // 1. 去括號註記 (反覆,以防有多個)
  for (let i=0;i<3;i++) {
    const before = n;
    n = n.replace(PAREN_END, '').trim();
    if (n === before) break;
  }
  // 2. 去 SEO 尾巴
  n = n.replace(SEO_RE, '').trim();
  // 3. 去日期/休息字串
  n = n.replace(HOURS_TAIL, '').trim();
  // 4. 「X店 一長串描述」→ 「X店」
  const m = n.match(CHAIN_TAIL);
  if (m) n = m[1].trim();
  return n;
}

const cleaned = [];
const seenNames = new Set();
let renamed = 0, removed = 0;
for (const p of arr) {
  const newName = clean(p.name);
  if (newName !== p.name) renamed++;
  if (!newName || newName.length < 2) { removed++; continue; }
  if (seenNames.has(newName)) { removed++; continue; }
  seenNames.add(newName);
  cleaned.push({ ...p, name: newName });
}

await fs.writeFile('scripts/new-places.json', JSON.stringify(cleaned, null, 2));
console.log(`原 ${arr.length} → 清理後 ${cleaned.length} (改名 ${renamed},去重/移除 ${removed})`);

// 顯示前/後對照(前 20 個被改名的)
let shown = 0;
for (let i=0; i<arr.length && shown<20; i++) {
  const nn = clean(arr[i].name);
  if (nn !== arr[i].name) {
    console.log(`  ${arr[i].name}\n  →  ${nn}\n`);
    shown++;
  }
}
