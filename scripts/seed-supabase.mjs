// 把 src/data/places.js 的 941 筆資料一次性灌進 Supabase 的 places 表。
//
// 跑法:cd parenting-app && node scripts/seed-supabase.mjs
// 前提:.env.local 已有 VITE_SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY。
// 跑完成功後,SUPABASE_SERVICE_ROLE_KEY 可以從 .env.local 刪掉(只是這次種子用,後續前端只需 anon key)。

import fs from 'fs/promises';
import { createClient } from '@supabase/supabase-js';

// ── 讀環境變數 ──────────────────────────────────────────
const env = await fs.readFile('.env.local', 'utf8');
function envVar(name) {
  const m = env.match(new RegExp(`^${name}=(.+)$`, 'm'));
  return m ? m[1].trim() : null;
}
const URL = envVar('VITE_SUPABASE_URL');
const SERVICE_KEY = envVar('SUPABASE_SERVICE_ROLE_KEY');
if (!URL || !SERVICE_KEY) {
  console.error('缺少 VITE_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

// ── 讀 places.js ────────────────────────────────────────
const placesText = await fs.readFile('src/data/places.js', 'utf8');
const m = placesText.match(/export const places = (\[[\s\S]*\]);?\s*$/);
const places = eval(m[1]);
console.log(`讀到 ${places.length} 筆地點`);

// ── 連線 Supabase(service_role 可繞 RLS) ────────────────
const sb = createClient(URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ── 健康檢查 ────────────────────────────────────────────
const { count: existing, error: countErr } = await sb
  .from('places')
  .select('*', { count: 'exact', head: true });
if (countErr) {
  console.error('連線失敗:', countErr.message);
  process.exit(1);
}
console.log(`Supabase places 表目前有 ${existing ?? 0} 筆`);
if (existing && existing > 0) {
  console.log('⚠️  表內已有資料。請手動清表後再跑,或改用 upsert(預設 insert 會撞 PK)。');
  const arg = process.argv[2];
  if (arg !== '--force-upsert') {
    console.log('要強制 upsert(用 id 為主鍵覆蓋):重跑加 --force-upsert');
    process.exit(0);
  }
}
const useUpsert = process.argv[2] === '--force-upsert';

// ── 把 places.js 的物件轉成 places 表的 row ─────────────
function toRow(p) {
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    country: p.country,
    region: p.region,
    address: p.address ?? null,
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    age_min: p.age_min ?? null,
    age_max: p.age_max ?? null,
    rating: p.rating ?? null,
    price_level: p.price_level ?? null,
    good_for_children: p.good_for_children ?? null,
    stroller_ok: p.stroller_ok ?? null,
    notes: p.notes ?? null,
    source_url: p.source_url ?? null,
    opening_weekday_text: p.opening_weekday_text ?? null,
    opening_periods: p.opening_periods ?? null,
    kid_facilities: p.kid_facilities ?? null,
    tags: p.tags ?? null,
    opened_year: p.opened_year ?? null,
    renovated_year: p.renovated_year ?? null,
    room_size_ping: p.room_size_ping ?? null,
    has_suite: p.has_suite ?? null,
    added_by: 'vincent',
  };
}

const rows = places.map(toRow);

// ── 分批寫(每批 200) ────────────────────────────────────
const BATCH = 200;
let done = 0;
for (let i = 0; i < rows.length; i += BATCH) {
  const slice = rows.slice(i, i + BATCH);
  const op = useUpsert
    ? sb.from('places').upsert(slice, { onConflict: 'id' })
    : sb.from('places').insert(slice);
  const { error } = await op;
  if (error) {
    console.error(`批次 ${i}-${i + slice.length} 失敗:`, error.message);
    console.error('範例 row:', JSON.stringify(slice[0], null, 2));
    process.exit(1);
  }
  done += slice.length;
  console.log(`  ${done}/${rows.length}`);
}

const { count: after } = await sb.from('places').select('*', { count: 'exact', head: true });
console.log(`\n完成。Supabase places 表現在有 ${after} 筆。`);
