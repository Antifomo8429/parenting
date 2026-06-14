import { useState } from "react";
import { supabase } from "../lib/supabase";

// 給家人朋友填的「推薦地點」表單。
// 送出的建議一律是 pending(等管理者審核),不會直接出現在地圖上。
// 經緯度等技術欄位不讓提案者填,等 Vincent 審核時再補。

const TYPES = [
  { value: "restaurant", label: "餐廳" },
  { value: "attraction", label: "遊樂設施 / 景點" },
  { value: "hotel", label: "飯店" },
];

const COUNTRIES = ["台灣", "日本", "韓國"];

const EMPTY = {
  suggester_name: "",
  name: "",
  type: "restaurant",
  country: "台灣",
  region: "",
  why_recommend: "",
  source_url: "",
};

function SuggestBox() {
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  const [errorMsg, setErrorMsg] = useState("");

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  const canSend =
    form.suggester_name.trim() &&
    form.name.trim() &&
    form.why_recommend.trim() &&
    status !== "sending";

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSend) return;
    setStatus("sending");
    setErrorMsg("");
    try {
      const { error } = await supabase.from("suggestions").insert({
        name: form.name.trim(),
        type: form.type,
        country: form.country,
        region: form.region.trim() || null,
        why_recommend: form.why_recommend.trim(),
        suggester_name: form.suggester_name.trim(),
        source_url: form.source_url.trim() || null,
        status: "pending", // 安全規則要求送出時必須是 pending
      });
      if (error) throw error;
      setStatus("done");
      setForm(EMPTY);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err.message || "送出失敗,請再試一次。");
    }
  }

  // 送出成功的感謝畫面
  if (status === "done") {
    return (
      <div className="bg-white rounded-2xl shadow-md p-6 text-center">
        <p className="font-semibold text-[#4A6072] mb-2">收到了,謝謝你的推薦!</p>
        <p className="text-sm text-slate-500 mb-5">
          你的建議已經送出,等管理者看過、確認資料後就會加進地圖。
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="bg-[#E8EDF1] text-[#3A4B5A] text-sm font-medium px-5 py-2 rounded-full hover:bg-[#dbe3ea] transition"
        >
          再推薦一個
        </button>
      </div>
    );
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 p-3 text-slate-700 focus:border-[#4A6072] focus:outline-none";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="bg-white rounded-2xl shadow-md p-6 space-y-4">
        <div>
          <p className="font-semibold text-slate-700">推薦一個你帶小孩去過的好地方</p>
          <p className="text-xs text-slate-500 mt-1">
            填好送出後,管理者會看過、補上地圖位置等資料,再加進大家的地圖。
          </p>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-600">
            你的名字 <span className="text-red-400">*</span>
          </label>
          <input
            value={form.suggester_name}
            onChange={(e) => update("suggester_name", e.target.value)}
            placeholder="讓管理者知道是誰推薦的"
            className={inputClass}
          />
        </div>

        <div>
          <label className="text-sm font-medium text-slate-600">
            地點名稱 <span className="text-red-400">*</span>
          </label>
          <input
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="例如:台北市立兒童新樂園"
            className={inputClass}
          />
        </div>

        <div>
          <label className="text-sm font-medium text-slate-600">這是什麼類型?</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {TYPES.map((t) => {
              const active = form.type === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => update("type", t.value)}
                  className={
                    "px-4 py-2 rounded-full text-sm font-medium transition " +
                    (active
                      ? "bg-[#4A6072] text-white"
                      : "bg-[#E8EDF1] text-[#3A4B5A] hover:bg-[#dbe3ea]")
                  }
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex gap-3">
          <div className="w-1/3">
            <label className="text-sm font-medium text-slate-600">國家</label>
            <select
              value={form.country}
              onChange={(e) => update("country", e.target.value)}
              className={inputClass}
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="text-sm font-medium text-slate-600">城市 / 地區</label>
            <input
              value={form.region}
              onChange={(e) => update("region", e.target.value)}
              placeholder="例如:台北市、沖繩"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className="text-sm font-medium text-slate-600">
            為什麼推薦? <span className="text-red-400">*</span>
          </label>
          <textarea
            rows={3}
            value={form.why_recommend}
            onChange={(e) => update("why_recommend", e.target.value)}
            placeholder="帶小孩去的真實感受:有什麼好玩、適合幾歲、有沒有尿布台或兒童餐…"
            className={inputClass + " resize-none"}
          />
        </div>

        <div>
          <label className="text-sm font-medium text-slate-600">
            Google 地圖連結或地址（選填）
          </label>
          <input
            value={form.source_url}
            onChange={(e) => update("source_url", e.target.value)}
            placeholder="貼上連結可以幫管理者更快確認位置"
            className={inputClass}
          />
        </div>
      </div>

      {status === "error" && (
        <div className="bg-red-50 text-red-700 rounded-2xl p-4 text-sm">
          <p className="font-semibold mb-1">送出失敗:</p>
          <p className="whitespace-pre-wrap break-words">{errorMsg}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={!canSend}
        className="w-full bg-[#4A6072] text-white font-semibold py-3 rounded-xl hover:bg-[#3a4d5d] disabled:opacity-50 transition"
      >
        {status === "sending" ? "送出中…" : "送出推薦"}
      </button>
    </form>
  );
}

export default SuggestBox;
