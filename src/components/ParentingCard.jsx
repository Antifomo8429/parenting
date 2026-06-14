// 一張教養卡片的長相（手機優先排版）
// 收到一筆 card 資料，把 11 個欄位排出來。

// 把證據強度數字（1-5）畫成星星，例如 3 → ★★★☆☆
function Stars({ level }) {
  const filled = "★".repeat(level);
  const empty = "☆".repeat(5 - level);
  return (
    <span className="text-amber-500" title={`證據強度 ${level} / 5 星`}>
      {filled}
      <span className="text-amber-300">{empty}</span>
    </span>
  );
}

// 一個有標題的小區塊，讓每個欄位看起來一致
function Section({ icon, title, children }) {
  return (
    <div className="mt-5">
      <h3 className="text-sm font-bold text-slate-500 mb-1 flex items-center gap-1">
        <span>{icon}</span>
        <span>{title}</span>
      </h3>
      <div className="text-slate-700 leading-relaxed">{children}</div>
    </div>
  );
}

function ParentingCard({ card }) {
  return (
    <article className="bg-white rounded-2xl shadow-md p-6 max-w-xl mx-auto">
      {/* 頂部：適用年齡 + 證據強度 */}
      <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
        <span>適用 {card.age_min}–{card.age_max} 歲</span>
        <Stars level={card.evidence_level} />
      </div>

      {/* 發展階段 */}
      <p className="text-xs font-semibold text-[#4A6072] mb-1">{card.stage}</p>

      {/* 情境（當標題用） */}
      <h2 className="text-xl font-bold text-slate-800 leading-snug">
        {card.situation}
      </h2>

      {/* 一句話總結 */}
      <div className="mt-3 bg-[#E8EDF1] text-[#3A4B5A] rounded-xl p-3 text-sm font-medium">
        💡 {card.tldr}
      </div>

      <Section icon="🧠" title="為什麼會這樣">
        {card.why}
      </Section>

      <Section icon="🌊" title="薩提爾觀點（冰山下的需求）">
        {card.satir}
      </Section>

      <Section icon="✅" title="正向教養做法">
        <ol className="list-decimal list-inside space-y-1">
          {card.positive_discipline.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </Section>

      <Section icon="🌏" title="文化適配提醒（台灣脈絡）">
        {card.culture_note}
      </Section>

      <Section icon="📚" title="出處與證據">
        <ul className="space-y-1 text-sm">
          {card.sources.map((s, i) => (
            <li key={i}>
              <span className="text-slate-800">
                {s.author}（{s.year}）《{s.work}》
              </span>
              <span className="text-slate-400">　— {s.note}</span>
            </li>
          ))}
        </ul>
      </Section>

      {/* 標籤 */}
      <div className="mt-5 flex flex-wrap gap-2">
        {card.tags.map((tag) => (
          <span
            key={tag}
            className="bg-slate-100 text-slate-600 text-xs px-3 py-1 rounded-full"
          >
            #{tag}
          </span>
        ))}
      </div>
    </article>
  );
}

export default ParentingCard;
