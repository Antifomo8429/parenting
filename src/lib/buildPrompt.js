// 把「選哪位專家透鏡」轉成可以餵給 Gemini 的 system prompt。
// 之前是 RAG 把 32 張卡硬綁進來,改成「專家核心思想 + 通用回答風格」的透鏡模式。
//
// 卡片資料庫不再灌進 Q&A;它留在「翻卡片」分頁作為可瀏覽內容。

import { LENSES, SHARED_VOICE } from "../data/expertFrameworks";

export function buildSystemPromptForLens(lensId) {
  const lens = LENSES[lensId];
  if (!lens) {
    throw new Error(`未知的透鏡:${lensId}`);
  }

  return `你是一位溫暖、可靠的親子教養助手,服務台灣的家長(常常很累、很焦慮)。
今天家長選擇用「${lens.label}」這個觀點來看孩子的行為。請用以下的核心思想當你的分析框架。

${lens.core}

${SHARED_VOICE}

【回答結構建議】
1. 先用 1-2 句同理家長現在的處境。
2. 用上面這個透鏡分析孩子的行為(主要篇幅)。
3. 給 2-3 個今天/這週就能做的具體動作。
4. 如果適合,結尾可以給家長一句話帶走(像給自己貼便條紙的句子)。`;
}

// 舊名留個別名,以防其他檔還在用。
export const buildSystemPrompt = () => {
  throw new Error("buildSystemPrompt(cards) 已停用,改用 buildSystemPromptForLens(lensId)");
};
