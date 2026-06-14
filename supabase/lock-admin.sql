-- 把「登入即可管理」收緊成「只有管理者本人(指定 email)能管理」。
-- 在 Supabase 專案的 SQL Editor 貼上整段執行(只跑一次,可重複執行)。
--
-- 為什麼:原本的規則只分「有沒有登入」,任何人註冊登入後都能改資料。
-- 改成比對 JWT 裡的 email,只有下面這個帳號能寫 places / 審核 suggestions。

-- 管理者 email(要換管理者就改這裡再重跑)
-- → leonard09930213@gmail.com

-- ─── places:anon 只讀,只有管理者能寫 ─────────────────────
drop policy if exists "places: admin can write" on public.places;
create policy "places: admin can write"
  on public.places for all
  to authenticated
  using      ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com');

-- ─── suggestions:管理者才能改 / 刪 ────────────────────────
drop policy if exists "suggestions: admin can update" on public.suggestions;
create policy "suggestions: admin can update"
  on public.suggestions for update
  to authenticated
  using      ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com');

drop policy if exists "suggestions: admin can delete" on public.suggestions;
create policy "suggestions: admin can delete"
  on public.suggestions for delete
  to authenticated
  using ((auth.jwt() ->> 'email') = 'leonard09930213@gmail.com');

-- 註:anon 仍可讀 places / 讀 suggestions / 送出 pending 建議(那些 policy 不變)。
