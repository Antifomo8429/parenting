// 呼叫 Google Gemini 的小工具。
//
// 兩種模式,自動切換:
//   本機開發(npm run dev) + 有 VITE_GEMINI_API_KEY → 直接打 Google(沿用舊流程,方便除錯)
//   其他情況(上線 build)                          → 改打後端代理 /api/gemini(金鑰藏伺服器端)
// 上線時「不要」在 Vercel 設 VITE_GEMINI_API_KEY,只設伺服器端的 GEMINI_API_KEY,
// 這樣瀏覽器拿不到金鑰。

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
// 想換模型只改這裡(以及後端 api/gemini.js 的 MODEL)。
const MODEL = "gemini-3.5-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// 本機開發且有金鑰時走直連,其餘走後端代理
const USE_DIRECT = import.meta.env.DEV && !!API_KEY;

// ── 直連 Google(僅本機開發用) ──────────────────────────
async function callDirect({ systemPrompt, userText, schema, temperature }) {
  const generationConfig = schema
    ? { temperature: temperature ?? 0, responseMimeType: "application/json", responseSchema: schema }
    : { temperature: temperature ?? 0.4 };
  const res = await fetch(`${ENDPOINT}?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig,
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini 回應錯誤(HTTP ${res.status}):${await res.text()}`);
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
}

// ── 後端代理(上線用) ───────────────────────────────────
async function callProxy({ systemPrompt, userText, schema, temperature }) {
  const res = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ systemPrompt, userText, schema, temperature }),
  });
  if (!res.ok) {
    let msg = `伺服器錯誤(HTTP ${res.status})`;
    try {
      const j = await res.json();
      if (j?.error) msg = j.error;
    } catch {
      /* 忽略非 JSON 回應 */
    }
    throw new Error(msg);
  }
  const { text } = await res.json();
  return text ?? "";
}

async function call(payload) {
  return USE_DIRECT ? callDirect(payload) : callProxy(payload);
}

// ── 對外 API(介面不變,既有呼叫端不用改) ────────────────
export async function askGemini(systemPrompt, userQuestion) {
  const text = await call({ systemPrompt, userText: userQuestion, temperature: 0.4 });
  if (!text) {
    throw new Error("Gemini 沒有回傳內容,請稍後再試一次。");
  }
  return text;
}

// 結構化模式:要求回傳符合 schema 的 JSON 並解析成物件。
export async function askGeminiJSON(systemPrompt, userText, schema) {
  const text = await call({ systemPrompt, userText, schema, temperature: 0 });
  return JSON.parse(text);
}
