// Vercel serverless function:Gemini 後端代理。
// 金鑰存在伺服器端環境變數 GEMINI_API_KEY(沒有 VITE_ 前綴 → 不會打包進瀏覽器)。
// 前端 src/lib/gemini.js 在上線時改打這支,瀏覽器永遠看不到金鑰。
//
// 請求 body:{ systemPrompt, userText, schema?, temperature? }
// 回應:{ text }  (JSON 模式時 text 是一段 JSON 字串,由前端 JSON.parse)

const MODEL = "gemini-3.5-flash"; // 與原本前端一致;換模型只改這行
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "只接受 POST" });
  }
  const KEY = process.env.GEMINI_API_KEY;
  if (!KEY) {
    return res.status(500).json({ error: "伺服器未設定 GEMINI_API_KEY" });
  }

  try {
    const { systemPrompt, userText, schema, temperature } = req.body || {};
    if (!systemPrompt || !userText) {
      return res.status(400).json({ error: "缺少 systemPrompt 或 userText" });
    }

    const generationConfig = schema
      ? {
          temperature: temperature ?? 0,
          responseMimeType: "application/json",
          responseSchema: schema,
        }
      : { temperature: temperature ?? 0.4 };

    const r = await fetch(`${ENDPOINT}?key=${KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig,
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      return res.status(502).json({ error: `Gemini 錯誤(HTTP ${r.status}):${detail}` });
    }

    const data = await r.json();
    const text =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
    if (!text) {
      return res.status(502).json({ error: "Gemini 沒有回傳內容" });
    }
    return res.status(200).json({ text });
  } catch (err) {
    return res.status(500).json({ error: err.message || "代理發生錯誤" });
  }
}
