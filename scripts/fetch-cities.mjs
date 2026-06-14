// 背景抓取台灣二線城市 + 海外新城市親子地點
// 用 Google Places API (New) Text Search
// 過濾 → 轉成 src/data/places.js 同 schema → 寫到 scripts/new-places.json
//
// 跑法: node scripts/fetch-cities.mjs
// 完成後再用主 session 把 new-places.json 內容合併進 places.js

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// ──── 讀 API 金鑰 ──────────────────────────────────────────
const envText = await fs.readFile(path.join(ROOT, '.env.local'), 'utf8');
const KEY = (envText.match(/VITE_GOOGLE_MAPS_KEY=([^\s]+)/) || [])[1];
if (!KEY) throw new Error('VITE_GOOGLE_MAPS_KEY not found in .env.local');

// ──── 讀現有 places.js,建 dedup 索引 + id 計數 ─────────────
const placesText = await fs.readFile(path.join(ROOT, 'src/data/places.js'), 'utf8');
const arrMatch = placesText.match(/export const places = (\[[\s\S]*\]);?\s*$/);
const existingPlaces = eval(arrMatch[1]);

const existingByLoc = new Map();   // 'lat3,lng3' → place
const existingByName = new Set();
for (const p of existingPlaces) {
  if (p.lat && p.lng) {
    existingByLoc.set(p.lat.toFixed(3) + ',' + p.lng.toFixed(3), p);
  }
  existingByName.add(p.name);
}

const idCounters = {};
for (const p of existingPlaces) {
  const m = p.id.match(/^([A-Z]{3,4})-([A-Z]+)-(\d+)$/);
  if (m) {
    const k = m[1] + '-' + m[2];
    idCounters[k] = Math.max(idCounters[k] || 0, +m[3]);
  }
}
function nextId(prefix, kind) {
  const k = prefix + '-' + kind;
  idCounters[k] = (idCounters[k] || 0) + 1;
  return `${prefix}-${kind}-${String(idCounters[k]).padStart(3, '0')}`;
}

// ──── 城市設定 ────────────────────────────────────────────
const CITY = {
  // 台灣二線
  '台中市': { prefix: 'TXG', country: '台灣', regionCode: 'TW', aliases: ['臺中'] },
  '高雄市': { prefix: 'KHH', country: '台灣', regionCode: 'TW', aliases: [] },
  '台南市': { prefix: 'TNN', country: '台灣', regionCode: 'TW', aliases: ['臺南'] },
  '宜蘭縣': { prefix: 'ILA', country: '台灣', regionCode: 'TW', aliases: ['宜蘭市', '宜蘭'] },
  '花蓮縣': { prefix: 'HUL', country: '台灣', regionCode: 'TW', aliases: ['花蓮市', '花蓮'] },
  '新竹市': { prefix: 'HSC', country: '台灣', regionCode: 'TW', aliases: [] },
  '嘉義市': { prefix: 'CYI', country: '台灣', regionCode: 'TW', aliases: [] },
  '彰化縣': { prefix: 'CHA', country: '台灣', regionCode: 'TW', aliases: ['彰化市', '彰化'] },
  // 海外新城市
  '京都':   { prefix: 'KYO', country: '日本', regionCode: 'JP', aliases: ['京都府', '京都市'] },
  '名古屋': { prefix: 'NGO', country: '日本', regionCode: 'JP', aliases: ['愛知県名古屋', '名古屋市'] },
  '札幌':   { prefix: 'SPK', country: '日本', regionCode: 'JP', aliases: ['北海道札幌', '札幌市'] },
};

function detectCity(addr, cityCandidates) {
  for (const c of cityCandidates) {
    if (addr.includes(c)) return c;
    for (const a of CITY[c].aliases || []) {
      if (addr.includes(a)) return c;
    }
  }
  return null;
}

// ──── 過濾規則 ────────────────────────────────────────────
const FORBIDDEN_NAME = /[|｜]/;     // 半形/全形管線符號 = 關鍵字灌水
const HEAVY_TASTE = /麻辣|麻油|燒烤|燒肉|羊肉爐|薑母鴨|韓式炸雞|串燒|川菜|湘菜|宮廷|麻辣鍋/;

// 餐廳菜式辨識
function detectCuisine(name, types, query) {
  const t = name;
  if (/火鍋|涮涮|しゃぶ/.test(t) || /火鍋/.test(query)) return '火鍋';
  if (/早午餐|brunch/i.test(t) || /早午餐/.test(query)) return '早午餐';
  if (/拉麵|ラーメン|ramen/i.test(t) || /拉麵|ラーメン/.test(query)) return '拉麵';
  if (/鐵板|teppan/i.test(t) || /鐵板/.test(query)) return '鐵板燒';
  if (/烏龍|うどん|udon/i.test(t) || /烏龍|うどん/.test(query)) return '烏龍麵';
  if (/壽司|寿司|sushi/i.test(t) || /壽司|寿司/.test(query)) return '壽司';
  if (/丼|どんぶり/.test(t) || /丼/.test(query)) return '丼飯';
  if (/粥/.test(t) || /粥/.test(query)) return '粥品';
  if (/定食|大戶屋|彌生|YAYOI|杏子|樹太老|定食8|まいどおおきに/i.test(t) || /定食/.test(query)) return '定食';
  return '日式定食';
}

// ──── Places API 包裝 ────────────────────────────────────
async function searchText(query, regionCode) {
  const body = {
    textQuery: query,
    languageCode: 'zh-TW',
    regionCode,
    maxResultCount: 20,
  };
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': KEY,
      'X-Goog-FieldMask': [
        'places.id', 'places.displayName', 'places.formattedAddress',
        'places.location', 'places.rating', 'places.userRatingCount',
        'places.regularOpeningHours', 'places.types', 'places.priceLevel',
        'places.businessStatus', 'places.googleMapsUri',
        'places.menuForChildren', 'places.goodForChildren',
        'places.parkingOptions', 'places.restroom',
      ].join(','),
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const txt = await r.text();
    console.error('[API error]', r.status, query, txt.slice(0, 200));
    return [];
  }
  const data = await r.json();
  return data.places || [];
}

// ──── 把 Places API 結果轉成本專案 schema ────────────────
function buildPlace(r, city, type, query) {
  const C = CITY[city];
  const name = r.displayName?.text || '';
  const addr = r.formattedAddress || '';
  const kf = [];
  if (r.menuForChildren) kf.push('兒童餐');
  if (r.parkingOptions && (r.parkingOptions.freeParkingLot || r.parkingOptions.paidParkingLot || r.parkingOptions.freeStreetParking)) kf.push('停車場');
  if (r.restroom) kf.push('廁所');
  if (type === 'attraction') kf.push('遊戲區');

  const tags = [];
  if (type === 'restaurant') {
    tags.push(detectCuisine(name, r.types || [], query));
  } else {
    const indoor = /博物館|館|工廠|樂園|遊樂場|VR|體驗|室內/i.test(name);
    if (indoor && !/動物園|公園|花園|植物園/.test(name)) {
      tags.push('室內', '雨天備案');
    } else {
      tags.push('戶外');
    }
  }

  const openingPeriods = (r.regularOpeningHours?.periods || []).map(pp => ({
    open:  pp.open  ? { day: pp.open.day,  hour: pp.open.hour,  minute: pp.open.minute || 0 } : undefined,
    close: pp.close ? { day: pp.close.day, hour: pp.close.hour, minute: pp.close.minute || 0 } : undefined,
  }));
  const openingText = r.regularOpeningHours?.weekdayDescriptions || [];

  return {
    id: nextId(C.prefix, type === 'restaurant' ? 'REST' : 'ATTR'),
    name,
    type,
    region: city,
    address: addr,
    lat: r.location?.latitude,
    lng: r.location?.longitude,
    age_min: 0,
    age_max: 12,
    kid_facilities: kf,
    stroller_ok: null,
    price_level: r.priceLevel || null,
    rating: r.rating,
    good_for_children: r.goodForChildren ?? null,
    opening_weekday_text: openingText,
    opening_periods: openingPeriods,
    notes: '',
    source_url: r.googleMapsUri || `https://www.google.com/maps/place/?q=place_id:${r.id}`,
    tags,
    country: C.country,
  };
}

// ──── 主流程:每個城市跑多個查詢 ──────────────────────────
const LOG = path.join(ROOT, 'scripts/fetch.log');
const OUT = path.join(ROOT, 'scripts/new-places.json');
const allNew = [];
let logBuf = '';
async function log(line) {
  const ts = new Date().toISOString().slice(11, 19);
  const txt = `[${ts}] ${line}\n`;
  logBuf += txt;
  process.stdout.write(txt);
  await fs.writeFile(LOG, logBuf);
}

// 每個查詢頂多保留前 N 名(由評分*評論數排序),避免某個查詢塞太多
const PER_QUERY_REST_KEEP = 5;
const PER_QUERY_ATTR_KEEP = 4;
const MIN_RATING = 4.2;
const MIN_REVIEWS = 100;
const MIN_REVIEWS_ATTR = 200;  // 親子景點熱門 → 評論門檻拉高,只挑真旺的

async function tick(city, type, query) {
  const C = CITY[city];
  const q = `${city} ${query}`;
  let results;
  try {
    results = await searchText(q, C.regionCode);
  } catch (e) {
    await log(`  ! fetch error: ${e.message}`);
    return 0;
  }
  // 預過濾
  const candidates = [];
  for (const r of results) {
    if (r.businessStatus && r.businessStatus !== 'OPERATIONAL') continue;
    const rc = r.userRatingCount || 0;
    const minReviews = type === 'attraction' ? MIN_REVIEWS_ATTR : MIN_REVIEWS;
    if (!r.rating || r.rating < MIN_RATING) continue;
    if (rc < minReviews) continue;
    const name = r.displayName?.text || '';
    if (!name || FORBIDDEN_NAME.test(name)) continue;
    if (type === 'restaurant' && HEAVY_TASTE.test(name)) continue;
    const addr = r.formattedAddress || '';
    const cityMatches = [city, ...(C.aliases || [])];
    if (!cityMatches.some(s => addr.includes(s))) continue;
    if (!r.location?.latitude) continue;
    const locKey = r.location.latitude.toFixed(3) + ',' + r.location.longitude.toFixed(3);
    if (existingByLoc.has(locKey)) continue;
    if (existingByName.has(name)) continue;
    // 排序分數 = rating × log(reviews)
    const score = r.rating * Math.log(rc + 1);
    candidates.push({ r, score, locKey, name });
  }
  // 排序後只留前 N
  candidates.sort((a, b) => b.score - a.score);
  const cap = type === 'restaurant' ? PER_QUERY_REST_KEEP : PER_QUERY_ATTR_KEEP;
  const kept = candidates.slice(0, cap);
  for (const { r, locKey, name } of kept) {
    const place = buildPlace(r, city, type, query);
    allNew.push(place);
    existingByLoc.set(locKey, place);
    existingByName.add(name);
  }
  return kept.length;
}

const REST_QUERIES_TW = ['定食', '火鍋', '早午餐', '拉麵', '鐵板燒', '烏龍麵', '壽司', '丼飯', '粥'];
const ATTR_QUERIES_TW = ['親子景點', '室內遊樂場', '觀光工廠', '兒童博物館', '親子公園', '水族館', '動物園', '科學博物館'];
// 海外 (查詢用混合中日,日語在地檢索)
const REST_QUERIES_JP = ['定食', 'うどん', '丼', '拉麵', '壽司', '鐵板燒', '早午餐', '親子レストラン'];
const ATTR_QUERIES_JP = ['親子景點', '水族館', '鉄道博物館', '動物園', '科学館', '遊樂園', '兒童博物館', 'キッズパーク'];

async function phaseCity(city, restQueries, attrQueries) {
  await log(`── ${city} (${CITY[city].prefix}/${CITY[city].country}) ──`);
  let totalKept = 0;
  for (const q of restQueries) {
    const k = await tick(city, 'restaurant', q);
    await log(`   REST  ${q.padEnd(8)} +${k}`);
    totalKept += k;
    await fs.writeFile(OUT, JSON.stringify(allNew, null, 2));
    await new Promise(r => setTimeout(r, 600));
  }
  for (const q of attrQueries) {
    const k = await tick(city, 'attraction', q);
    await log(`   ATTR  ${q.padEnd(8)} +${k}`);
    totalKept += k;
    await fs.writeFile(OUT, JSON.stringify(allNew, null, 2));
    await new Promise(r => setTimeout(r, 600));
  }
  await log(`   小計 ${city}: +${totalKept}\n`);
}

// ── Phase 1: 台灣二線
const TW_CITIES = ['台中市', '高雄市', '台南市', '宜蘭縣', '花蓮縣', '新竹市', '嘉義市', '彰化縣'];
await log('=== Phase 1: 台灣二線城市 ===');
for (const c of TW_CITIES) await phaseCity(c, REST_QUERIES_TW, ATTR_QUERIES_TW);
await log(`*** Phase 1 done. 累積新增: ${allNew.length} ***\n`);

// ── Phase 2: 海外新城市
const JP_CITIES = ['京都', '名古屋', '札幌'];
await log('=== Phase 2: 日本新城市 ===');
for (const c of JP_CITIES) await phaseCity(c, REST_QUERIES_JP, ATTR_QUERIES_JP);
await log(`*** Phase 2 done. 累積新增: ${allNew.length} ***\n`);

await fs.writeFile(OUT, JSON.stringify(allNew, null, 2));
await log(`\n全部完成。共 ${allNew.length} 筆新地點寫入 ${path.relative(ROOT, OUT)}`);
