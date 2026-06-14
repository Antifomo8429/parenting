// Supabase client(只用 publishable/anon key,可安全打包進前端)
import { createClient } from "@supabase/supabase-js";

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!URL || !ANON) {
  console.warn(
    "[supabase] 找不到 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY,共編功能會失效。"
  );
}

export const supabase = createClient(URL, ANON, {
  auth: {
    persistSession: true,        // 管理者 magic link 登入後 session 留著
    autoRefreshToken: true,
  },
});
