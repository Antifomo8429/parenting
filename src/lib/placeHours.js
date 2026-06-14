// 營業時間判斷工具
// Google Places 的 opening_periods 格式：
//   [{ open:{day,hour,minute}, close:{day,hour,minute} }, ...]
//   day: 0=星期日, 1=星期一 ... 6=星期六。可能跨夜（close 在隔天）。
//   若某 period 沒有 close，視為 24 小時營業。

const WEEK = 7 * 24 * 60; // 一週的分鐘數

function mow(day, hour, minute) {
  return day * 24 * 60 + hour * 60 + minute;
}

// 指定時間 date 該地點是否營業。
// 回傳 true / false；若沒有營業時間資料則回傳 null（無法判斷）。
export function isOpenAt(place, date) {
  const periods = place.opening_periods;
  if (!periods || periods.length === 0) return null;

  const t = mow(date.getDay(), date.getHours(), date.getMinutes());

  for (const p of periods) {
    if (!p.open) continue;
    // 沒有 close = 24 小時營業
    if (!p.close) return true;

    let start = mow(p.open.day, p.open.hour, p.open.minute);
    let end = mow(p.close.day, p.close.hour, p.close.minute);
    if (end <= start) end += WEEK; // 跨夜或跨週

    // 檢查 t 與 t+一週（處理週日跨週的情形）
    if ((t >= start && t < end) || (t + WEEK >= start && t + WEEK < end)) {
      return true;
    }
  }
  return false;
}

// 取得「今天」的營業時間文字（給顯示用）。
export function todayHoursText(place) {
  const list = place.opening_weekday_text;
  if (!list || list.length === 0) return "營業時間未提供";
  // Google 的 weekdayDescriptions 是「星期一…星期日」順序（index 0 = 星期一）
  const jsDay = new Date().getDay(); // 0=日..6=六
  const idx = jsDay === 0 ? 6 : jsDay - 1;
  return list[idx] || list[0];
}
