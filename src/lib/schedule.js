// 行程的作息判斷工具：把「考慮孩子作息」變成具體提醒。
import { isOpenAt } from "./placeHours";

export const toMin = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const toStr = (min) => {
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

// 孩子作息時段（分鐘）
const NAP = [13 * 60, 15 * 60]; // 13:00–15:00 午睡
const LUNCH = [11 * 60 + 30, 13 * 60]; // 11:30–13:00
const DINNER = [17 * 60 + 30, 19 * 60]; // 17:30–19:00

const overlap = (aStart, aEnd, [bStart, bEnd]) => aStart < bEnd && aEnd > bStart;

// 分析整份行程，回傳每一站的提醒 + 整體建議
export function analyzeItinerary(stops, placeById) {
  // 依抵達時間排序
  const sorted = [...stops].sort((a, b) => toMin(a.arrival) - toMin(b.arrival));

  const perStop = sorted.map((stop, i) => {
    const place = placeById[stop.place_id];
    const start = toMin(stop.arrival);
    const end = start + Number(stop.duration_min || 0);
    const warnings = [];

    if (place) {
      // 午睡時段排了「遊樂設施」這種重點活動
      if (place.type === "attraction" && overlap(start, end, NAP)) {
        warnings.push("這段卡到午睡時間（13:00–15:00），孩子可能需要休息，重點活動建議避開。");
      }
      // 餐廳在抵達時間是否營業
      if (place.type === "restaurant" && place.opening_periods?.length) {
        const d = new Date();
        d.setHours(Math.floor(start / 60), start % 60, 0, 0);
        if (isOpenAt(place, d) === false) {
          warnings.push(`這個時間（${stop.arrival}）可能沒有營業，建議確認營業時間。`);
        }
      }
    }

    // 與上一站的緩衝時間
    if (i > 0) {
      const prev = sorted[i - 1];
      const prevEnd = toMin(prev.arrival) + Number(prev.duration_min || 0);
      const gap = start - prevEnd;
      if (gap < 0) {
        warnings.push("和上一站時間重疊了，行程排太緊。");
      } else if (gap < 30) {
        warnings.push("距離上一站只留了不到 30 分鐘，帶孩子移動建議多留點緩衝。");
      }
    }

    return { stop, place, start, end, warnings };
  });

  // 整體建議：用餐時段有沒有安排吃飯
  const dayStart = perStop.length ? perStop[0].start : null;
  const dayEnd = perStop.length ? Math.max(...perStop.map((s) => s.end)) : null;
  const hasMealIn = (win) =>
    perStop.some(
      (s) => s.place?.type === "restaurant" && overlap(s.start, s.end, win)
    );

  const tips = [];
  if (dayStart !== null) {
    if (dayStart <= LUNCH[1] && dayEnd >= LUNCH[0] && !hasMealIn(LUNCH))
      tips.push("午餐時段（11:30–13:00）還沒安排吃飯，記得幫孩子留用餐時間。");
    if (dayStart <= DINNER[1] && dayEnd >= DINNER[0] && !hasMealIn(DINNER))
      tips.push("晚餐時段（17:30–19:00）還沒安排吃飯。");
  }

  return { perStop, tips };
}
