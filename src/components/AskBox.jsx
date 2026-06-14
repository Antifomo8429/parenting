import { useState } from "react";
import { LENSES } from "../data/expertFrameworks";
import { buildSystemPromptForLens } from "../lib/buildPrompt";
import { askGemini } from "../lib/gemini";

// 透鏡選擇器的順序(預設「綜合」,因為它涵蓋面最廣)
const LENS_ORDER = ["integrated", "satir", "positive_discipline"];
const DEFAULT_LENS = "integrated";

const EXAMPLES = [
  "兩歲在賣場躺地大哭怎麼辦?",
  "孩子最近一直說『不要』,我快要崩潰了",
  "青少年整天滑手機,該強制沒收嗎?",
  "他打妹妹的時候,我應該介入到什麼程度?",
];

function AskBox() {
  const [question, setQuestion] = useState("");
  const [lens, setLens] = useState(DEFAULT_LENS);
  const [answer, setAnswer] = useState("");
  const [answerLens, setAnswerLens] = useState(""); // 記住「這個答案是用哪個透鏡產的」
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleAsk(q) {
    const text = (q ?? question).trim();
    if (!text || loading) return;
    setQuestion(text);
    setLoading(true);
    setError("");
    setAnswer("");
    try {
      const systemPrompt = buildSystemPromptForLens(lens);
      const result = await askGemini(systemPrompt, text);
      setAnswer(result);
      setAnswerLens(lens);
    } catch (err) {
      setError(err.message || "發生未知錯誤,請再試一次。");
    } finally {
      setLoading(false);
    }
  }

  const currentLens = LENSES[lens];

  return (
    <div className="space-y-4">
      {/* 透鏡選擇器 */}
      <div className="bg-white rounded-2xl shadow-md p-6">
        <p className="font-semibold text-slate-700 mb-1">先選一個觀點來看孩子</p>
        <p className="text-xs text-slate-500 mb-3">
          {currentLens.tagline}
        </p>
        <div className="flex flex-wrap gap-2">
          {LENS_ORDER.map((id) => {
            const L = LENSES[id];
            const active = lens === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setLens(id)}
                disabled={loading}
                className={
                  "px-4 py-2 rounded-full text-sm font-medium transition disabled:opacity-50 " +
                  (active
                    ? "bg-[#4A6072] text-white shadow-sm"
                    : "bg-[#E8EDF1] text-[#3A4B5A] hover:bg-[#dbe3ea]")
                }
              >
                {L.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 輸入區 */}
      <div className="bg-white rounded-2xl shadow-md p-6">
        <label htmlFor="ask" className="font-semibold text-slate-700">
          說說你的困擾,我用「{currentLens.label}」的觀點陪你看
        </label>
        <textarea
          id="ask"
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="例如:我家三歲的孩子最近很愛說『不要』,怎麼辦?"
          className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-slate-700 focus:border-[#4A6072] focus:outline-none resize-none"
        />

        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => handleAsk(ex)}
              disabled={loading}
              className="text-xs text-[#4A6072] bg-[#E8EDF1] px-3 py-1 rounded-full hover:bg-[#dbe3ea] disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleAsk()}
          disabled={loading || !question.trim()}
          className="mt-4 w-full bg-[#4A6072] text-white font-semibold py-3 rounded-xl hover:bg-[#3a4d5d] disabled:opacity-50 transition"
        >
          {loading ? `用「${currentLens.label}」觀點思考中…` : `用「${currentLens.label}」觀點問問看`}
        </button>
      </div>

      {/* 錯誤訊息 */}
      {error && (
        <div className="bg-red-50 text-red-700 rounded-2xl p-4 text-sm">
          <p className="font-semibold mb-1">出了點問題:</p>
          <p className="whitespace-pre-wrap break-words">{error}</p>
        </div>
      )}

      {/* 載入中 */}
      {loading && (
        <div className="text-center text-slate-400 py-6">
          <p className="text-sm">正在用「{currentLens.label}」的觀點整理回答…</p>
        </div>
      )}

      {/* 答案 */}
      {answer && !loading && (
        <div className="bg-white rounded-2xl shadow-md p-6">
          <p className="text-xs text-[#4A6072] font-medium mb-3">
            {LENSES[answerLens]?.label} 觀點
          </p>
          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
            {answer}
          </p>
          <p className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-400">
            本回答以經典理論的觀點層次為框架,僅供參考;遇到嚴重或持續的狀況,請尋求專業協助(兒童心智科 / 113 / 1925)。
          </p>
        </div>
      )}
    </div>
  );
}

export default AskBox;
