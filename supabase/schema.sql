-- 親子陪伴 App — Supabase 共編資料庫
-- 在 Supabase 專案的 SQL Editor 貼上整段執行(只跑一次)。
--
-- 模型:
--   places       — 已合併進主資料庫的地點(目前 941 筆 + 之後核准的建議)
--                  anon 可讀,只有登入的管理者(=Vincent)可寫
--   suggestions  — 家人朋友的建議,等管理者審核
--                  anon 可讀也可送出,只有管理者能改 status / 刪
--
-- 管理者 = 你登入 Supabase 的那個 email(後續 magic link)。

-- ─── places(已合併) ───────────────────────────────────────
create table if not exists public.places (
  id                   text primary key,
  name                 text not null,
  type                 text not null check (type in ('restaurant','attraction','hotel')),
  country              text not null,
  region               text not null,
  address              text,
  lat                  double precision,
  lng                  double precision,
  age_min              int,
  age_max              int,
  rating               numeric(3,1),
  price_level          text,
  good_for_children    boolean,
  stroller_ok          boolean,
  notes                text,
  source_url           text,
  opening_weekday_text jsonb,
  opening_periods      jsonb,
  kid_facilities       jsonb,
  tags                 jsonb,
  -- 飯店專屬欄位(其他類型留 null)
  opened_year          int,
  renovated_year       int,
  room_size_ping       numeric,
  has_suite            boolean,
  -- 系譜 / 來源
  added_by             text default 'vincent',     -- 'vincent' 或 suggester name
  from_suggestion_id   uuid,                       -- 若由建議審核而來,記錄原 id
  approved_at          timestamptz default now(),
  created_at           timestamptz default now()
);

create index if not exists places_country_region_idx on public.places (country, region);
create index if not exists places_type_idx on public.places (type);

-- ─── suggestions(等審核) ─────────────────────────────────
create table if not exists public.suggestions (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  type            text not null check (type in ('restaurant','attraction','hotel')),
  country         text default '台灣',
  region          text,
  address         text,
  lat             double precision,
  lng             double precision,
  age_min         int,
  age_max         int,
  notes           text,
  source_url      text,
  tags            jsonb default '[]'::jsonb,
  -- 提案者填的欄位
  suggester_name  text,
  why_recommend   text,
  -- 審核狀態
  status          text default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_note   text,
  reviewed_at     timestamptz,
  created_at      timestamptz default now()
);

create index if not exists suggestions_status_idx on public.suggestions (status, created_at desc);

-- ─── RLS:打開 ────────────────────────────────────────────
alter table public.places      enable row level security;
alter table public.suggestions enable row level security;

-- ─── RLS:places — anon 只讀,管理者全權 ──────────────────
drop policy if exists "places: anon can read"        on public.places;
drop policy if exists "places: admin can write"      on public.places;

create policy "places: anon can read"
  on public.places for select
  using (true);

create policy "places: admin can write"
  on public.places for all
  to authenticated
  using      ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com');

-- ─── RLS:suggestions — anon 可讀可送,管理者可改可刪 ─────
drop policy if exists "suggestions: anyone can read"    on public.suggestions;
drop policy if exists "suggestions: anyone can submit"  on public.suggestions;
drop policy if exists "suggestions: admin can update"   on public.suggestions;
drop policy if exists "suggestions: admin can delete"   on public.suggestions;

create policy "suggestions: anyone can read"
  on public.suggestions for select
  using (true);

-- anon 可以送出建議,但 status 必須是 pending(防灌)
create policy "suggestions: anyone can submit"
  on public.suggestions for insert
  with check (status = 'pending');

create policy "suggestions: admin can update"
  on public.suggestions for update
  to authenticated
  using      ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com');

create policy "suggestions: admin can delete"
  on public.suggestions for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com');

-- ─── 完成 ────────────────────────────────────────────────
-- 跑完後:
--   1. 從 supabase.com/project/_/settings/api 複製 Project URL 與 anon (public) key
--   2. 貼到 parenting-app/.env.local:
--        VITE_SUPABASE_URL=https://xxx.supabase.co
--        VITE_SUPABASE_ANON_KEY=eyJxxx...
--   3. 再從同一頁複製 service_role (secret) key
--        貼到 parenting-app/.env.local 作為一次性種子用:
--        SUPABASE_SERVICE_ROLE_KEY=eyJxxx...
--      (跑完種子腳本後可以從 .env.local 刪掉,只留 anon key)
