// 把 scripts/new-places.json 合併進 src/data/places.js
// 找到 export const places = [...] 陣列結尾 ]; 之前,插入新地點 JSON

import fs from 'fs/promises';

const placesPath = 'src/data/places.js';
const newPath = 'scripts/new-places.json';

const src = await fs.readFile(placesPath, 'utf8');
const news = JSON.parse(await fs.readFile(newPath, 'utf8'));

// 找最後一個 ]; (對應 export 陣列結尾)
const m = src.match(/^([\s\S]*?)(\];?\s*)$/);
if (!m) throw new Error('places.js 結尾找不到 ];');

// 既有陣列尾巴是 「  },\n]」 還是 「  }\n]」?  讀最後幾字
const beforeClose = m[1];
// 確保最後一個元素後有逗號
const trimmed = beforeClose.replace(/\s*$/, '');
const needsComma = !trimmed.endsWith(',');
const sep = needsComma ? ',\n' : '\n';

// 把新陣列序列化(只要內容,不含外層 [ ])
const innerJson = JSON.stringify(news, null, 2).slice(1, -1).trim();

const merged = trimmed + sep + '  ' + innerJson + '\n];\n';

// 備份原檔
await fs.copyFile(placesPath, placesPath + '.bak-' + Date.now());
await fs.writeFile(placesPath, merged);

console.log(`合併完成。新增 ${news.length} 筆。`);
console.log(`places.js 大小:`, (await fs.stat(placesPath)).size, 'bytes');
