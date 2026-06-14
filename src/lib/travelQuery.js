// 把家長的中文句子解析成地圖篩選條件（交給 Gemini 解析，程式負責實際篩選）
import { askGeminiJSON } from "./gemini";

const SYSTEM = `你是親子旅遊查詢的「條件解析器」。把家長的中文句子拆解成篩選條件，只輸出 JSON。

規則：
- region：台北→「台北市」；新北或其轄區(板橋/新店/三重/蘆洲/中和/土城/淡水)→「新北市」；台中→「台中市」；高雄→「高雄市」；台南→「台南市」；新竹市→「新竹市」；新竹縣→「新竹縣」；嘉義→「嘉義市」；彰化→「彰化縣」；宜蘭/礁溪→「宜蘭縣」；花蓮/太魯閣→「花蓮縣」；沖繩→「沖繩」；福岡→「福岡」；濟州/濟洲→「濟州」；釜山→「釜山」；東京→「東京」；大阪→「大阪」；京都→「京都」；名古屋→「名古屋」；札幌/北海道→「札幌」；首爾→「首爾」；沒提到→「all」。
- placeType：吃東西/餐廳/早午餐/咖啡→「restaurant」；玩/遊樂園/公園/景點/溜滑梯/放電→「attraction」；住宿/飯店/溫泉→「hotel」；沒提到→「all」。
- openMode 與 time：提到具體時間(如「下午三點」「晚上七點」)→ openMode=「custom」、time 用 24 小時制 HH:MM（下午三點=15:00、晚上七點=19:00、中午=12:00）；提到「現在」→ openMode=「now」、time 留空字串；沒提到時間→ openMode=「any」、time 留空字串。
- indoorOnly：提到室內/雨天/下雨/怕曬→ true；否則 false。
- cuisine：提到吃的種類→「火鍋」「鐵板燒」「早午餐」「定食」「拉麵」「烏龍麵」「壽司」「丼飯」(親子丼/牛丼/海鮮丼)「粥品」(清粥)；沒指定或非吃的→「all」。提到 cuisine 時 placeType 應為 restaurant。`;

const SCHEMA = {
  type: "object",
  properties: {
    region: { type: "string", enum: ["台北市", "新北市", "台中市", "高雄市", "台南市", "新竹市", "新竹縣", "嘉義市", "彰化縣", "宜蘭縣", "花蓮縣", "沖繩", "福岡", "京都", "名古屋", "札幌", "濟州", "釜山", "東京", "大阪", "首爾", "all"] },
    placeType: { type: "string", enum: ["restaurant", "attraction", "hotel", "all"] },
    cuisine: { type: "string", enum: ["火鍋", "鐵板燒", "早午餐", "定食", "拉麵", "烏龍麵", "壽司", "丼飯", "粥品", "all"] },
    openMode: { type: "string", enum: ["any", "now", "custom"] },
    time: { type: "string" },
    indoorOnly: { type: "boolean" },
  },
  required: ["region", "placeType", "cuisine", "openMode", "indoorOnly"],
};

export function parseTravelQuery(text) {
  return askGeminiJSON(SYSTEM, text, SCHEMA);
}
