// 用 Gemini 從「候選地點」排出一天親子行程（只挑資料庫裡的地點，不自己編）
import { askGeminiJSON } from "./gemini";
import { todayHoursText } from "./placeHours";

const TYPE_LABEL = { restaurant: "餐廳", attraction: "景點", hotel: "飯店" };

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    stops: {
      type: "array",
      items: {
        type: "object",
        properties: {
          place_id: { type: "string" },
          arrival: { type: "string" }, // HH:MM
          duration_min: { type: "number" },
          note: { type: "string" },
        },
        required: ["place_id", "arrival", "duration_min"],
      },
    },
  },
  required: ["title", "stops"],
};

export async function planItinerary(request, age, candidates) {
  const list = candidates
    .map(
      (p) =>
        `${p.id}｜${p.name}｜${TYPE_LABEL[p.type]}｜${p.region}｜${p.tags.join("/")}｜營業:${todayHoursText(p)}｜座標(${p.lat?.toFixed(3)},${p.lng?.toFixed(3)})`
    )
    .join("\n");

  const system = `你是專業的親子一日行程規劃師，服務台灣家長。請根據家長的需求，從下方「候選地點」中挑選並排出一天的行程，輸出 JSON。

【鐵則】
1. 只能使用候選地點清單中的 place_id，絕對不可以自己編造地點或 id。
2. 一天安排 3～5 站，依抵達時間先後排列。
3. 考慮孩子的年齡與作息：
   - 午睡時段 13:00–15:00 不要排激烈或重點的遊樂設施（可排餐廳、回飯店休息、或溫和的點）。
   - 用餐時段一定要安排餐廳：午餐 11:30–13:00、晚餐 17:30–19:00。
   - 站與站之間至少留 30 分鐘緩衝（帶孩子移動慢）。
   - 餐廳要在「抵達時間」確實有營業（參考各地點的營業時段）。
4. 盡量挑彼此距離近的地點（用座標判斷），減少奔波。
5. 每站給 duration_min（停留分鐘）與一句 note（為什麼排這、給家長的小提醒）。
6. 若候選地點不足以排好一天，就老實少排幾站，不要硬湊。

【候選地點】
${list}`;

  return askGeminiJSON(system, `${request}（孩子 ${age} 歲）`, SCHEMA);
}
