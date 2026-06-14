import { useState, useMemo, useEffect } from "react";
import { usePlaces } from "../lib/usePlaces";
import { analyzeItinerary, toStr, toMin } from "../lib/schedule";
import { parseTravelQuery } from "../lib/travelQuery";
import { planItinerary } from "../lib/planItinerary";

const PLAN_EXAMPLES = [
  "台北雨天親子一日遊",
  "高雄一日遊，想吃也想玩",
  "沖繩親子一天行程",
];

const TYPE_ICON = { restaurant: "🍽️", attraction: "🎠", hotel: "🏨" };
const TYPE_LABEL = { restaurant: "餐廳", attraction: "遊樂設施", hotel: "飯店" };
const STORAGE_KEY = "itinerary_v1";

function Itinerary({ age }) {
  const { places, loading: placesLoading, error: placesError } = usePlaces();

  // 以 id 快速查地點 + 給下拉選單分組
  const placeById = useMemo(
    () => Object.fromEntries(places.map((p) => [p.id, p])),
    [places]
  );
  const grouped = useMemo(
    () => ({
      attraction: places.filter((p) => p.type === "attraction"),
      restaurant: places.filter((p) => p.type === "restaurant"),
      hotel: places.filter((p) => p.type === "hotel"),
    }),
    [places]
  );

  const [title, setTitle] = useState("親子一日遊");
  const [stops, setStops] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return saved?.stops || [];
    } catch {
      return [];
    }
  });

  // 新增一站的暫存欄位
  const [placeId, setPlaceId] = useState("");
  const [arrival, setArrival] = useState("10:00");
  const [duration, setDuration] = useState(90);

  // Gemini 自動排行程
  const [planReq, setPlanReq] = useState("");
  const [planning, setPlanning] = useState(false);
  const [planErr, setPlanErr] = useState("");

  async function handlePlan(q) {
    const req = (q ?? planReq).trim();
    if (!req || planning) return;
    setPlanReq(req);
    setPlanning(true);
    setPlanErr("");
    try {
      // 先解析地區，縮小候選地點（避免把全部 300+ 個都丟給 AI）
      const parsed = await parseTravelQuery(req);
      let cand = places.filter((p) => age >= p.age_min && age <= p.age_max);
      if (parsed.region && parsed.region !== "all")
        cand = cand.filter((p) => p.region === parsed.region);
      if (cand.length === 0) {
        setPlanErr("這個地區/年齡目前還沒有足夠的地點可以排，試試換個地區或年齡。");
        return;
      }
      // 太多就取評分前 70 個
      if (cand.length > 70)
        cand = [...cand].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 70);

      const plan = await planItinerary(req, age, cand);
      const newStops = (plan.stops || [])
        .filter((s) => placeById[s.place_id])
        .map((s) => ({
          uid: crypto.randomUUID(),
          place_id: s.place_id,
          arrival: s.arrival || "10:00",
          duration_min: Number(s.duration_min) || 90,
          note: s.note || "",
        }));
      if (newStops.length === 0) {
        setPlanErr("AI 沒有排出可用的行程，請換個說法或縮小地區再試。");
        return;
      }
      if (plan.title) setTitle(plan.title);
      setStops(newStops);
    } catch (err) {
      setPlanErr(err.message || "排行程時出了點問題，請再試一次。");
    } finally {
      setPlanning(false);
    }
  }

  // 任何改動都存進瀏覽器，下次打開還在
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ title, stops }));
  }, [title, stops]);

  const { perStop, tips } = useMemo(
    () => analyzeItinerary(stops, placeById),
    [stops]
  );

  function addStop() {
    if (!placeId) return;
    setStops((s) => [
      ...s,
      { uid: crypto.randomUUID(), place_id: placeId, arrival, duration_min: Number(duration) },
    ]);
    setPlaceId("");
  }
  function removeStop(uid) {
    setStops((s) => s.filter((x) => x.uid !== uid));
  }
  function clearAll() {
    if (confirm("確定要清空整個行程嗎？")) setStops([]);
  }

  if (placesError) {
    return (
      <div className="bg-red-50 text-red-700 rounded-2xl p-4 text-sm">
        <p className="font-semibold mb-1">讀地點資料庫失敗:</p>
        <p>{placesError.message || String(placesError)}</p>
      </div>
    );
  }
  if (placesLoading) {
    return (
      <div className="text-center text-slate-400 py-10">
        <p>正在從 Supabase 載入地點…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 行程標題 */}
      <div className="bg-white rounded-2xl shadow-md p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full text-lg font-bold text-[#4A6072] focus:outline-none"
        />
        <p className="text-xs text-slate-400 mt-1">
          針對 {age} 歲的孩子・會自動提醒午睡與用餐時段
        </p>
      </div>

      {/* Gemini 自動排行程 */}
      <div className="bg-white rounded-2xl shadow-md p-4">
        <p className="text-sm font-semibold text-slate-700">✨ 讓 Gemini 幫我排一天</p>
        <div className="flex gap-2 mt-2">
          <input
            type="text"
            value={planReq}
            onChange={(e) => setPlanReq(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handlePlan()}
            placeholder="例如：台北雨天親子一日遊"
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#4A6072] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handlePlan()}
            disabled={planning || !planReq.trim()}
            className="bg-[#4A6072] text-white text-sm font-semibold px-4 rounded-xl disabled:opacity-50"
          >
            {planning ? "排程中…" : "排行程"}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PLAN_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => handlePlan(ex)}
              disabled={planning}
              className="text-xs text-[#4A6072] bg-[#E8EDF1] px-2.5 py-1 rounded-full disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
        {planErr && <p className="text-xs text-red-600 mt-2">{planErr}</p>}
        <p className="text-xs text-slate-400 mt-2">
          會依「上方孩子年齡」考慮午睡與用餐時段，從資料庫挑地點排好；排完可再手動微調。
        </p>
      </div>

      {/* 新增站點 */}
      <div className="bg-white rounded-2xl shadow-md p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700">或手動加一個地點到行程</p>
        <select
          value={placeId}
          onChange={(e) => setPlaceId(e.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700"
        >
          <option value="">選擇地點…</option>
          {["attraction", "restaurant", "hotel"].map((t) => (
            <optgroup key={t} label={`${TYPE_ICON[t]} ${TYPE_LABEL[t]}`}>
              {grouped[t].map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.region}）
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <div className="flex items-center gap-3">
          <label className="text-sm text-slate-500">到達
            <input
              type="time"
              value={arrival}
              onChange={(e) => setArrival(e.target.value)}
              className="ml-1 rounded-lg border border-slate-200 px-2 py-1 text-sm"
            />
          </label>
          <label className="text-sm text-slate-500">停留
            <input
              type="number"
              min="15"
              step="15"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="ml-1 w-16 rounded-lg border border-slate-200 px-2 py-1 text-sm"
            />
            分
          </label>
        </div>
        <button
          type="button"
          onClick={addStop}
          disabled={!placeId}
          className="w-full bg-[#4A6072] text-white font-semibold py-2.5 rounded-xl disabled:opacity-50"
        >
          加入行程
        </button>
      </div>

      {/* 整體作息提醒 */}
      {tips.length > 0 && (
        <div className="bg-amber-50 text-amber-800 rounded-2xl p-4 text-sm space-y-1">
          {tips.map((t, i) => (
            <p key={i}>🍼 {t}</p>
          ))}
        </div>
      )}

      {/* 行程時間軸 */}
      {perStop.length > 0 ? (
        <div className="space-y-3">
          {perStop.map(({ stop, place, start, end, warnings }) => (
            <div key={stop.uid} className="bg-white rounded-2xl shadow-sm p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#4A6072] font-bold">
                    {toStr(start)} – {toStr(end)}
                  </p>
                  <h3 className="font-bold text-slate-800">
                    {place ? `${TYPE_ICON[place.type]} ${place.name}` : "（地點已不存在）"}
                  </h3>
                  {place && (
                    <p className="text-xs text-slate-400">
                      {place.region}・{TYPE_LABEL[place.type]}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeStop(stop.uid)}
                  className="text-xs text-slate-400 hover:text-red-500"
                >
                  移除
                </button>
              </div>
              {stop.note && (
                <p className="text-xs text-slate-500 mt-2">📝 {stop.note}</p>
              )}
              {warnings.map((w, i) => (
                <p
                  key={i}
                  className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mt-2"
                >
                  ⚠️ {w}
                </p>
              ))}
            </div>
          ))}

          <button
            type="button"
            onClick={clearAll}
            className="text-xs text-slate-400 underline"
          >
            清空行程
          </button>
        </div>
      ) : (
        <div className="text-center text-slate-400 py-10">
          <p className="text-3xl mb-2">🗓️</p>
          <p>還沒有任何站點。</p>
          <p className="text-sm mt-1">從上面選地點、設定到達時間，開始排一天吧。</p>
        </div>
      )}
    </div>
  );
}

export default Itinerary;
