import { useEffect, useState } from "react";
import { APIProvider, useMapsLibrary } from "@vis.gl/react-google-maps";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/useAuth";

// 管理者審核後台。
// 未登入 → 顯示 magic link 登入。
// 登入後 → 列出建議,可核准 / 拒絕 / 刪除。
// 核准會跳出小表單:用 Google 查座標、補年齡,確認後併入 places(就會出現在地圖)。

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY;

const TYPE_LABEL = { restaurant: "餐廳", attraction: "遊樂設施", hotel: "飯店" };
const STATUS_LABEL = {
  pending: "待審核",
  approved: "已核准",
  rejected: "已拒絕",
};
const STATUS_STYLE = {
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-slate-100 text-slate-400",
};

// ── 登入畫面 ──────────────────────────────────────────────
function SignIn({ onSend }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSend(e) {
    e.preventDefault();
    if (!email.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const { error } = await onSend(email.trim());
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(err.message || "寄送失敗,請再試一次。");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="bg-white rounded-2xl shadow-md p-6 text-center">
        <p className="font-semibold text-[#4A6072] mb-2">登入連結已寄出</p>
        <p className="text-sm text-slate-500">
          請到 <span className="font-medium">{email}</span> 收信,點信裡的連結就會登入。
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSend} className="bg-white rounded-2xl shadow-md p-6 space-y-3">
      <div>
        <p className="font-semibold text-slate-700">管理者登入</p>
        <p className="text-xs text-slate-500 mt-1">
          輸入你的 email,我們寄一條登入連結給你(不用密碼)。只有你能審核建議。
        </p>
      </div>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="你的 email"
        className="w-full rounded-xl border border-slate-200 p-3 text-slate-700 focus:border-[#4A6072] focus:outline-none"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={sending || !email.trim()}
        className="w-full bg-[#4A6072] text-white font-semibold py-3 rounded-xl hover:bg-[#3a4d5d] disabled:opacity-50 transition"
      >
        {sending ? "寄送中…" : "寄登入連結給我"}
      </button>
    </form>
  );
}

// ── 單筆建議卡 ────────────────────────────────────────────
function SuggestionRow({ s, busy, onApprove, onReject, onDelete }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-slate-800">{s.name}</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {[s.country, s.region].filter(Boolean).join("・")}・{TYPE_LABEL[s.type] || s.type}
          </p>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${STATUS_STYLE[s.status]}`}>
          {STATUS_LABEL[s.status] || s.status}
        </span>
      </div>

      {s.why_recommend && (
        <p className="text-sm text-slate-600 whitespace-pre-wrap">{s.why_recommend}</p>
      )}

      <div className="text-xs text-slate-400 space-y-0.5">
        {s.suggester_name && <p>推薦人:{s.suggester_name}</p>}
        {s.source_url && (
          <p className="break-all">
            連結:
            <a
              href={s.source_url}
              target="_blank"
              rel="noreferrer"
              className="text-[#4A6072] underline ml-1"
            >
              {s.source_url}
            </a>
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {s.status !== "approved" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onApprove(s)}
            className="text-xs px-3 py-1.5 rounded-full bg-[#4A6072] text-white hover:bg-[#3a4d5d] disabled:opacity-50 transition"
          >
            核准
          </button>
        )}
        {s.status !== "rejected" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onReject(s)}
            className="text-xs px-3 py-1.5 rounded-full bg-[#E8EDF1] text-[#3A4B5A] hover:bg-[#dbe3ea] disabled:opacity-50 transition"
          >
            拒絕
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => onDelete(s)}
          className="text-xs px-3 py-1.5 rounded-full text-red-500 hover:bg-red-50 disabled:opacity-50 transition"
        >
          刪除
        </button>
      </div>
    </div>
  );
}

// ── 核准表單:補座標 / 年齡,確認後併入 places ────────────
function ApproveForm({ s, onCancel, onMerged }) {
  // 用 Places API(地圖既有、已啟用)查座標,不必另外開 Geocoding API
  const placesLib = useMapsLibrary("places");

  const [draft, setDraft] = useState({
    name: s.name,
    type: s.type,
    country: s.country || "台灣",
    region: s.region || "",
    address: "",
    lat: null,
    lng: null,
    age_min: 0,
    age_max: 15,
    notes: s.why_recommend || "",
    source_url: s.source_url || "",
  });
  const [geoState, setGeoState] = useState("idle"); // idle | loading | ok | fail
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function up(field, value) {
    setDraft((d) => ({ ...d, [field]: value }));
  }

  async function lookup() {
    if (!placesLib) return;
    setGeoState("loading");
    setError("");
    const query = [draft.name, draft.region, draft.country]
      .filter(Boolean)
      .join(" ");
    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery: query,
        fields: ["location", "formattedAddress", "displayName"],
        maxResultCount: 1,
      });
      if (!places || places.length === 0) {
        setGeoState("fail");
        return;
      }
      const p = places[0];
      setDraft((d) => ({
        ...d,
        lat: p.location.lat(),
        lng: p.location.lng(),
        address: p.formattedAddress || d.address,
      }));
      setGeoState("ok");
    } catch (err) {
      setError(err.message || "查詢失敗");
      setGeoState("fail");
    }
  }

  const hasCoords = draft.lat != null && draft.lng != null;

  async function confirm() {
    if (!hasCoords || saving) return;
    setSaving(true);
    setError("");
    try {
      // 1) 寫進 places(id 用建議的 uuid 加前綴,保證唯一、可追溯來源)
      const placeRow = {
        id: `SUG-${s.id}`,
        name: draft.name.trim(),
        type: draft.type,
        country: draft.country,
        region: draft.region.trim() || draft.country,
        address: draft.address || null,
        lat: draft.lat,
        lng: draft.lng,
        age_min: Number(draft.age_min),
        age_max: Number(draft.age_max),
        notes: draft.notes.trim() || null,
        source_url: draft.source_url.trim() || null,
        good_for_children: true,
        // 跟現有資料形狀一致:這兩欄用空陣列,TravelMap 有些地方沒防 null
        tags: [],
        kid_facilities: [],
        added_by: s.suggester_name || "suggestion",
        from_suggestion_id: s.id,
      };
      const { error: insErr } = await supabase
        .from("places")
        .upsert(placeRow, { onConflict: "id" });
      if (insErr) throw insErr;

      // 2) 把建議標成已核准
      const { error: updErr } = await supabase
        .from("suggestions")
        .update({ status: "approved", reviewed_at: new Date().toISOString() })
        .eq("id", s.id);
      if (updErr) throw updErr;

      onMerged();
    } catch (err) {
      setError(err.message || "併入失敗,請再試一次。");
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm text-slate-700 focus:border-[#4A6072] focus:outline-none";

  return (
    <div className="bg-[#F6F7F9] rounded-xl p-4 mt-3 space-y-3 border border-slate-200">
      <p className="text-sm font-semibold text-[#4A6072]">核准並加入地圖</p>

      <div className="flex gap-2">
        <div className="flex-1">
          <label className="text-xs text-slate-500">名稱</label>
          <input value={draft.name} onChange={(e) => up("name", e.target.value)} className={inputClass} />
        </div>
        <div className="w-28">
          <label className="text-xs text-slate-500">類型</label>
          <select value={draft.type} onChange={(e) => up("type", e.target.value)} className={inputClass}>
            <option value="restaurant">餐廳</option>
            <option value="attraction">遊樂設施</option>
            <option value="hotel">飯店</option>
          </select>
        </div>
      </div>

      <div className="flex gap-2">
        <div className="w-24">
          <label className="text-xs text-slate-500">國家</label>
          <input value={draft.country} onChange={(e) => up("country", e.target.value)} className={inputClass} />
        </div>
        <div className="flex-1">
          <label className="text-xs text-slate-500">城市 / 地區</label>
          <input value={draft.region} onChange={(e) => up("region", e.target.value)} className={inputClass} />
        </div>
      </div>

      {/* 地圖位置 */}
      <div>
        <div className="flex items-center justify-between">
          <label className="text-xs text-slate-500">地圖位置(經緯度)</label>
          <button
            type="button"
            onClick={lookup}
            disabled={!placesLib || geoState === "loading"}
            className="text-xs px-3 py-1 rounded-full bg-[#E8EDF1] text-[#3A4B5A] hover:bg-[#dbe3ea] disabled:opacity-50 transition"
          >
            {geoState === "loading" ? "查詢中…" : "用名稱查地圖位置"}
          </button>
        </div>
        {hasCoords ? (
          <p className="text-xs text-green-700 mt-1">
            已定位:{draft.lat.toFixed(5)}, {draft.lng.toFixed(5)}
            {draft.address ? ` ・ ${draft.address}` : ""}
          </p>
        ) : geoState === "fail" ? (
          <p className="text-xs text-red-600 mt-1">查不到,試著把名稱或城市寫清楚一點再查一次。</p>
        ) : (
          <p className="text-xs text-slate-400 mt-1">按右邊按鈕自動帶出座標(地圖上要有位置才能加入)。</p>
        )}
      </div>

      <div className="flex gap-2 items-end">
        <div className="flex-1">
          <label className="text-xs text-slate-500">適合年齡(歲)</label>
          <div className="flex items-center gap-2">
            <input
              type="number" min="0" max="15" value={draft.age_min}
              onChange={(e) => up("age_min", e.target.value)}
              className={inputClass + " w-16"}
            />
            <span className="text-slate-400 text-sm">到</span>
            <input
              type="number" min="0" max="15" value={draft.age_max}
              onChange={(e) => up("age_max", e.target.value)}
              className={inputClass + " w-16"}
            />
          </div>
        </div>
      </div>

      <div>
        <label className="text-xs text-slate-500">說明(會顯示在地圖卡片)</label>
        <textarea rows={2} value={draft.notes} onChange={(e) => up("notes", e.target.value)} className={inputClass + " resize-none"} />
      </div>

      {error && <p className="text-sm text-red-600 whitespace-pre-wrap">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={confirm}
          disabled={!hasCoords || saving}
          className="text-sm px-4 py-2 rounded-full bg-[#4A6072] text-white hover:bg-[#3a4d5d] disabled:opacity-50 transition"
        >
          {saving ? "加入中…" : "確認核准並加入地圖"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="text-sm px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50 transition"
        >
          取消
        </button>
      </div>
    </div>
  );
}

// ── 審核後台主體 ──────────────────────────────────────────
function ReviewList({ onSignOut, userEmail }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [approvingId, setApprovingId] = useState(null); // 正在填核准表單的那筆
  const [filter, setFilter] = useState("pending"); // pending | all

  async function load() {
    setLoading(true);
    setError("");
    let q = supabase.from("suggestions").select("*").order("created_at", { ascending: false });
    if (filter === "pending") q = q.eq("status", "pending");
    const { data, error } = await q;
    if (error) setError(error.message);
    else setRows(data || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function setStatus(s, status) {
    setBusyId(s.id);
    const { error } = await supabase
      .from("suggestions")
      .update({ status, reviewed_at: new Date().toISOString() })
      .eq("id", s.id);
    setBusyId(null);
    if (error) return setError(error.message);
    load();
  }

  async function remove(s) {
    if (!window.confirm(`確定刪除「${s.name}」這筆建議?`)) return;
    setBusyId(s.id);
    const { error } = await supabase.from("suggestions").delete().eq("id", s.id);
    setBusyId(null);
    if (error) return setError(error.message);
    load();
  }

  const pendingCount = rows.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl shadow-md p-4 flex items-center justify-between">
        <div>
          <p className="font-semibold text-slate-700">審核後台</p>
          <p className="text-xs text-slate-400 mt-0.5">{userEmail}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="text-xs px-3 py-1.5 rounded-full bg-[#E8EDF1] text-[#3A4B5A] hover:bg-[#dbe3ea] transition"
        >
          登出
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilter("pending")}
          className={`text-xs px-3 py-1 rounded-full transition ${
            filter === "pending"
              ? "bg-[#4A6072] text-white"
              : "bg-white text-slate-500 border border-slate-200"
          }`}
        >
          只看待審核{filter === "pending" ? `(${rows.length})` : ""}
        </button>
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`text-xs px-3 py-1 rounded-full transition ${
            filter === "all"
              ? "bg-[#4A6072] text-white"
              : "bg-white text-slate-500 border border-slate-200"
          }`}
        >
          看全部
        </button>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 rounded-2xl p-4 text-sm whitespace-pre-wrap">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-center text-slate-400 py-8 text-sm">載入中…</p>
      ) : rows.length === 0 ? (
        <p className="text-center text-slate-400 py-8 text-sm">
          {filter === "pending" ? "目前沒有待審核的建議。" : "還沒有任何建議。"}
        </p>
      ) : (
        rows.map((s) => (
          <div key={s.id}>
            <SuggestionRow
              s={s}
              busy={busyId === s.id}
              onApprove={(x) => setApprovingId(x.id)}
              onReject={(x) => setStatus(x, "rejected")}
              onDelete={remove}
            />
            {approvingId === s.id && (
              <ApproveForm
                s={s}
                onCancel={() => setApprovingId(null)}
                onMerged={() => {
                  setApprovingId(null);
                  load();
                }}
              />
            )}
          </div>
        ))
      )}
    </div>
  );
}

function AdminPanel() {
  const { session, loading, user, signInWithEmail, signOut } = useAuth();

  if (loading) {
    return <p className="text-center text-slate-400 py-8 text-sm">載入中…</p>;
  }

  if (!session) {
    return <SignIn onSend={signInWithEmail} />;
  }

  // APIProvider 讓核准表單能用 Google Geocoder 查座標
  return (
    <APIProvider apiKey={MAPS_KEY}>
      <ReviewList onSignOut={signOut} userEmail={user?.email} />
    </APIProvider>
  );
}

export default AdminPanel;
