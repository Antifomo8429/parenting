import { useState } from "react";
import { cards } from "./data/cards";
import ParentingCard from "./components/ParentingCard";
import AskBox from "./components/AskBox";
import TravelMap from "./components/TravelMap";
import Itinerary from "./components/Itinerary";
import SuggestBox from "./components/SuggestBox";
import AdminPanel from "./components/AdminPanel";

function App() {
  // age 是「使用者目前選的孩子年齡」，預設 2 歲。
  // useState 是 React 記住這個數字的方法；改變它，畫面會自動重畫。
  const [age, setAge] = useState(2);

  // tab 決定目前看哪個畫面："guide"（翻卡片）或 "ask"（問問題）。
  const [tab, setTab] = useState("guide");

  // 從所有卡片中，挑出「適用年齡範圍涵蓋目前年齡」的卡片。
  const matched = cards.filter(
    (card) => age >= card.age_min && age <= card.age_max
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9]">
      {/* 頂部標題列 */}
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-xl mx-auto px-6 pt-4">
          <h1 className="text-lg font-bold text-[#4A6072]">
            親子陪伴 · 成長指南
          </h1>
          {/* 分頁切換 */}
          <div className="flex gap-6 mt-3 -mb-px">
            <button
              type="button"
              onClick={() => setTab("guide")}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                tab === "guide"
                  ? "border-[#4A6072] text-[#4A6072]"
                  : "border-transparent text-slate-400"
              }`}
            >
              翻卡片
            </button>
            <button
              type="button"
              onClick={() => setTab("ask")}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                tab === "ask"
                  ? "border-[#4A6072] text-[#4A6072]"
                  : "border-transparent text-slate-400"
              }`}
            >
              問問題
            </button>
            <button
              type="button"
              onClick={() => setTab("map")}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                tab === "map"
                  ? "border-[#4A6072] text-[#4A6072]"
                  : "border-transparent text-slate-400"
              }`}
            >
              旅遊地圖
            </button>
            <button
              type="button"
              onClick={() => setTab("plan")}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                tab === "plan"
                  ? "border-[#4A6072] text-[#4A6072]"
                  : "border-transparent text-slate-400"
              }`}
            >
              行程
            </button>
            <button
              type="button"
              onClick={() => setTab("suggest")}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                tab === "suggest"
                  ? "border-[#4A6072] text-[#4A6072]"
                  : "border-transparent text-slate-400"
              }`}
            >
              推薦地點
            </button>
            <button
              type="button"
              onClick={() => setTab("admin")}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                tab === "admin"
                  ? "border-[#4A6072] text-[#4A6072]"
                  : "border-transparent text-slate-400"
              }`}
            >
              管理
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-6 py-6">
        {/* 年齡滑桿：翻卡片與旅遊地圖共用同一個孩子年齡 */}
        {(tab === "guide" || tab === "map" || tab === "plan") && (
          <div className="bg-white rounded-2xl shadow-md p-6 mb-6">
            <div className="flex items-baseline justify-between mb-3">
              <label htmlFor="age" className="font-semibold text-slate-700">
                孩子的年齡
              </label>
              <span className="text-2xl font-bold text-[#4A6072]">
                {age} 歲
              </span>
            </div>
            <input
              id="age"
              type="range"
              min="0"
              max="15"
              step="0.5"
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full accent-[#4A6072]"
            />
            <div className="flex justify-between text-xs text-slate-400 mt-1">
              <span>0 歲</span>
              <span>15 歲</span>
            </div>
          </div>
        )}

        {/* 翻卡片 */}
        {tab === "guide" &&
          (matched.length > 0 ? (
            <div className="space-y-6">
              {matched.map((card) => (
                <ParentingCard key={card.id} card={card} />
              ))}
            </div>
          ) : (
            <div className="text-center text-slate-400 py-12">
              <p className="text-4xl mb-2">🔍</p>
              <p>這個年齡目前還沒有卡片。</p>
              <p className="text-sm mt-1">
                （試試把滑桿移到 1.5–3 歲，會看到第一張範例卡）
              </p>
            </div>
          ))}

        {/* 問問題 */}
        {tab === "ask" && <AskBox />}

        {/* 旅遊地圖 */}
        {tab === "map" && <TravelMap age={age} />}

        {/* 行程規劃 */}
        {tab === "plan" && <Itinerary age={age} />}

        {/* 推薦地點(家人朋友送建議) */}
        {tab === "suggest" && <SuggestBox />}

        {/* 管理(登入後審核建議) */}
        {tab === "admin" && <AdminPanel />}
      </main>
    </div>
  );
}

export default App;
