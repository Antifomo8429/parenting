import { useState, useMemo, useEffect } from "react";
import { APIProvider, Map, Marker, InfoWindow, useMap } from "@vis.gl/react-google-maps";
import { usePlaces } from "../lib/usePlaces";
import { isOpenAt, todayHoursText } from "../lib/placeHours";
import { parseTravelQuery } from "../lib/travelQuery";

const NL_EXAMPLES = [
  "我在台北市下午三點要吃東西",
  "高雄新開幕的親子飯店",
  "下雨天新北有什麼室內的地方玩",
];

const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY;
const TAIPEI = { lat: 25.0375, lng: 121.5637 };

// 地圖隨篩選結果自動縮放到剛好框住所有標記
function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    if (points.length === 0) {
      map.setCenter(TAIPEI);
      map.setZoom(11);
      return;
    }
    if (points.length === 1) {
      map.setCenter({ lat: points[0].lat, lng: points[0].lng });
      map.setZoom(15);
      return;
    }
    const bounds = new window.google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 60);
  }, [map, points]);
  return null;
}

// 國家與各國地區改成在 component 內從 usePlaces 派生(資料現在從 Supabase 來,非同步)。

const TYPE_LABEL = { restaurant: "餐廳", attraction: "遊樂設施", hotel: "飯店" };
const TYPE_ICON = { restaurant: "🍽️", attraction: "🎠", hotel: "🏨" };

const priceText = (l) => (l ? "$".repeat(l) : "");

// 小工具：可切換的膠囊按鈕
function Pill({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-xs px-3 py-1 rounded-full transition ${
        active
          ? "bg-[#4A6072] text-white"
          : "bg-white text-slate-500 border border-slate-200"
      }`}
    >
      {children}
    </button>
  );
}

function OpenBadge({ place }) {
  const open = isOpenAt(place, new Date());
  if (open === null) return null;
  return (
    <span
      className={`text-xs px-2 py-0.5 rounded-full ${
        open ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-400"
      }`}
    >
      {open ? "營業中" : "已打烊"}
    </span>
  );
}

function PlaceCard({ place, onLocate }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-slate-800">
            {TYPE_ICON[place.type]} {place.name}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {place.region}・{TYPE_LABEL[place.type]}
            {place.rating ? `・⭐ ${place.rating}` : ""}
            {place.price_level ? `・${priceText(place.price_level)}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-xs text-slate-400 whitespace-nowrap">
            {place.age_min}–{place.age_max} 歲
          </span>
          <OpenBadge place={place} />
        </div>
      </div>

      <p className="text-sm text-slate-600 mt-2">{place.address}</p>
      {place.opening_weekday_text?.length > 0 && (
        <p className="text-xs text-slate-400 mt-1">🕒 {todayHoursText(place)}</p>
      )}
      {(place.room_size_ping || place.opened_year || place.renovated_year) && (
        <p className="text-xs text-slate-400 mt-1">
          🛏{" "}
          {[
            place.room_size_ping ? `標準房約 ${place.room_size_ping} 坪` : null,
            place.opened_year ? `${place.opened_year} 年開幕` : null,
            place.renovated_year ? `${place.renovated_year} 年整修` : null,
          ]
            .filter(Boolean)
            .join("・")}
        </p>
      )}

      {place.kid_facilities.length > 0 && (
        <p className="text-xs text-slate-500 mt-2">
          設施：{place.kid_facilities.join("、")}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {place.tags.map((t) => (
          <span
            key={t}
            className={`text-xs px-2 py-0.5 rounded-full ${
              t === "雨天備案" || t === "室內"
                ? "bg-[#E8EDF1] text-[#3A4B5A]"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            #{t}
          </span>
        ))}
      </div>

      {place.notes && (
        <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mt-2">
          💬 {place.notes}
        </p>
      )}

      <div className="mt-3 flex gap-4 text-xs">
        <button
          type="button"
          onClick={() => onLocate(place)}
          className="text-[#4A6072] font-medium"
        >
          在地圖上看 →
        </button>
        {place.source_url && (
          <a
            href={place.source_url}
            target="_blank"
            rel="noreferrer"
            className="text-[#4A6072] font-medium"
          >
            Google 地圖 ↗
          </a>
        )}
      </div>
    </div>
  );
}

function TravelMap({ age }) {
  const { places, loading: placesLoading, error: placesError } = usePlaces();
  const [selected, setSelected] = useState(null);
  const [country, setCountry] = useState("all");
  const [region, setRegion] = useState("all");
  const [type, setType] = useState("all");
  const [cuisine, setCuisine] = useState("all");
  const [indoorOnly, setIndoorOnly] = useState(false);
  const [minRoom, setMinRoom] = useState(0); // 飯店最小坪數
  const [newOnly, setNewOnly] = useState(false); // 只看 2018 後新開飯店
  const [suiteOnly, setSuiteOnly] = useState(false); // 只看有套房
  const [openMode, setOpenMode] = useState("any"); // any | now | custom
  const [customTime, setCustomTime] = useState("15:00");

  // 從資料動態算「有哪些國家」「每國有哪些地區」
  const COUNTRIES = useMemo(
    () => [...new Set(places.map((p) => p.country || "台灣"))],
    [places]
  );
  const REGIONS_BY_COUNTRY = useMemo(() => {
    const r = {};
    for (const p of places) {
      const c = p.country || "台灣";
      (r[c] ||= new Set()).add(p.region);
    }
    return r;
  }, [places]);

  // 自然語言查詢
  const [query, setQuery] = useState("");
  const [parsing, setParsing] = useState(false);
  const [nlError, setNlError] = useState("");

  async function handleAsk(q) {
    const text = (q ?? query).trim();
    if (!text || parsing) return;
    setQuery(text);
    setParsing(true);
    setNlError("");
    try {
      const r = await parseTravelQuery(text);
      // 把 Gemini 解析出的條件，套用到下面的篩選鈕
      setRegion(r.region || "all");
      setType(r.placeType || "all");
      setCuisine(r.cuisine || "all");
      setIndoorOnly(!!r.indoorOnly);
      setOpenMode(r.openMode || "any");
      if (r.openMode === "custom" && r.time) setCustomTime(r.time);
    } catch (err) {
      setNlError(err.message || "看不太懂這句話，試著換個說法？");
    } finally {
      setParsing(false);
    }
  }

  // 計算「指定時間是否營業」要比對的時間點
  const targetDate = useMemo(() => {
    if (openMode === "now") return new Date();
    if (openMode === "custom") {
      const [h, m] = customTime.split(":").map(Number);
      const d = new Date();
      d.setHours(h, m, 0, 0);
      return d;
    }
    return null;
  }, [openMode, customTime]);

  const matched = useMemo(() => {
    return places.filter((p) => {
      if (!(age >= p.age_min && age <= p.age_max)) return false;
      if (country !== "all" && (p.country || "台灣") !== country) return false;
      if (region !== "all" && p.region !== region) return false;
      if (type !== "all" && p.type !== type) return false;
      if (cuisine !== "all" && !p.tags.includes(cuisine)) return false;
      if (indoorOnly && !(p.tags.includes("室內") || p.tags.includes("雨天備案")))
        return false;
      // 飯店專屬：房間坪數、新開幕
      if (p.type === "hotel") {
        if (minRoom > 0 && !(p.room_size_ping >= minRoom)) return false;
        if (newOnly && !(p.opened_year >= 2018 || p.renovated_year >= 2018)) return false;
        if (suiteOnly && !p.has_suite) return false;
      }
      if (targetDate) {
        // 只保留「在該時間確定營業」的（時間未知者排除）
        if (isOpenAt(p, targetDate) !== true) return false;
      }
      return true;
    });
  }, [age, country, region, type, cuisine, indoorOnly, minRoom, newOnly, suiteOnly, targetDate]);

  if (!KEY) {
    return (
      <div className="bg-red-50 text-red-700 rounded-2xl p-4 text-sm">
        找不到地圖金鑰。請確認 .env.local 有 VITE_GOOGLE_MAPS_KEY，並重新啟動 npm run dev。
      </div>
    );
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
    <div>
      {/* 自然語言查詢 */}
      <div className="bg-white rounded-2xl shadow-md p-4 mb-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAsk()}
            placeholder="用說的：我在台北市下午三點要吃東西"
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 focus:border-[#4A6072] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleAsk()}
            disabled={parsing || !query.trim()}
            className="bg-[#4A6072] text-white text-sm font-semibold px-4 rounded-xl disabled:opacity-50"
          >
            {parsing ? "理解中…" : "問"}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {NL_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => handleAsk(ex)}
              disabled={parsing}
              className="text-xs text-[#4A6072] bg-[#E8EDF1] px-2.5 py-1 rounded-full disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
        {nlError && <p className="text-xs text-red-600 mt-2">{nlError}</p>}
        <p className="text-xs text-slate-400 mt-2">
          ↓ Gemini 會把你的句子轉成下面的篩選條件
        </p>
      </div>

      {/* 篩選列 */}
      <div className="bg-white rounded-2xl shadow-md p-4 mb-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <Pill active={country === "all"} onClick={() => { setCountry("all"); setRegion("all"); }}>全部國家</Pill>
          {COUNTRIES.map((c) => (
            <Pill key={c} active={country === c} onClick={() => { setCountry(c); setRegion("all"); }}>{c}</Pill>
          ))}
        </div>
        {country !== "all" && (
          <div className="flex flex-wrap gap-1.5">
            <Pill active={region === "all"} onClick={() => setRegion("all")}>全部地區</Pill>
            {[...REGIONS_BY_COUNTRY[country]].map((r) => (
              <Pill key={r} active={region === r} onClick={() => setRegion(r)}>{r}</Pill>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Pill active={type === "all"} onClick={() => setType("all")}>全部類型</Pill>
          <Pill active={type === "restaurant"} onClick={() => setType("restaurant")}>🍽️ 餐廳</Pill>
          <Pill active={type === "attraction"} onClick={() => setType("attraction")}>🎠 遊樂設施</Pill>
          <Pill active={type === "hotel"} onClick={() => setType("hotel")}>🏨 飯店</Pill>
          <Pill active={indoorOnly} onClick={() => setIndoorOnly((v) => !v)}>☔ 雨天備案</Pill>
        </div>
        {(type === "all" || type === "restaurant") && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-400 mr-1">菜式：</span>
            <Pill active={cuisine === "all"} onClick={() => setCuisine("all")}>不限</Pill>
            {["定食", "火鍋", "早午餐", "拉麵", "鐵板燒", "烏龍麵", "壽司", "丼飯", "粥品"].map((c) => (
              <Pill key={c} active={cuisine === c} onClick={() => setCuisine(c)}>{c}</Pill>
            ))}
          </div>
        )}
        {(type === "all" || type === "hotel") && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-400 mr-1">飯店：</span>
            <Pill active={minRoom === 0} onClick={() => setMinRoom(0)}>房間不限</Pill>
            <Pill active={minRoom === 12} onClick={() => setMinRoom(12)}>≥12坪</Pill>
            <Pill active={minRoom === 14} onClick={() => setMinRoom(14)}>≥14坪</Pill>
            <Pill active={newOnly} onClick={() => setNewOnly((v) => !v)}>🆕 2018後新開/翻新</Pill>
            <Pill active={suiteOnly} onClick={() => setSuiteOnly((v) => !v)}>🛋 有套房</Pill>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400 mr-1">營業：</span>
          <Pill active={openMode === "any"} onClick={() => setOpenMode("any")}>不限</Pill>
          <Pill active={openMode === "now"} onClick={() => setOpenMode("now")}>現在營業中</Pill>
          <Pill active={openMode === "custom"} onClick={() => setOpenMode("custom")}>指定時間</Pill>
          {openMode === "custom" && (
            <input
              type="time"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1"
            />
          )}
        </div>
      </div>

      <p className="text-sm text-slate-500 mb-3">
        符合條件的地點，共{" "}
        <span className="font-bold text-[#4A6072]">{matched.length}</span> 個
        {openMode === "custom" && `（${customTime} 營業中）`}
      </p>

      <APIProvider apiKey={KEY}>
        <div className="rounded-2xl overflow-hidden shadow-md" style={{ height: 360 }}>
          <Map
            defaultCenter={TAIPEI}
            defaultZoom={11}
            gestureHandling="greedy"
            clickableIcons={false}
          >
            <FitBounds points={matched} />
            {matched.map((p) => (
              <Marker
                key={p.id}
                position={{ lat: p.lat, lng: p.lng }}
                title={p.name}
                onClick={() => setSelected(p)}
              />
            ))}
            {selected && (
              <InfoWindow
                position={{ lat: selected.lat, lng: selected.lng }}
                onCloseClick={() => setSelected(null)}
              >
                <div style={{ maxWidth: 220, lineHeight: 1.5 }}>
                  <strong>
                    {TYPE_ICON[selected.type]} {selected.name}
                  </strong>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    {selected.region}・{TYPE_LABEL[selected.type]}
                    {selected.rating ? `・⭐ ${selected.rating}` : ""}
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>{selected.address}</div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>🕒 {todayHoursText(selected)}</div>
                  {selected.source_url && (
                    <a href={selected.source_url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#4A6072" }}>
                      在 Google 地圖開啟 ↗
                    </a>
                  )}
                </div>
              </InfoWindow>
            )}
          </Map>
        </div>
      </APIProvider>

      <div className="mt-4 space-y-3">
        {matched.length > 0 ? (
          matched.map((p) => <PlaceCard key={p.id} place={p} onLocate={setSelected} />)
        ) : (
          <div className="text-center text-slate-400 py-10">
            <p className="text-3xl mb-2">🗺️</p>
            <p>沒有符合這些條件的地點。</p>
            <p className="text-sm mt-1">試試放寬年齡、地區或營業時間。</p>
          </div>
        )}
      </div>

      <p className="mt-4 text-xs text-slate-400">
        ⚠️ 名稱、地址、座標、營業時間、設施為 Google 真實資料；推車友善、尿布台/哺乳室仍待逐筆補充確認。
      </p>
    </div>
  );
}

export default TravelMap;
