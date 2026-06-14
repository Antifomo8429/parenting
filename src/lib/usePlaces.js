// 從 Supabase 抓 places(全 941 筆 + 之後審核合併進來的)。
// 用 module 級別的 promise 當 cache,多個 component 共享同一次抓取。

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

let cache = null;       // 抓回來的陣列
let inflight = null;    // 正在進行的 promise

async function fetchAll() {
  if (cache) return cache;
  if (inflight) return inflight;
  inflight = (async () => {
    // Supabase 預設一次最多回 1000 筆,941 筆剛好一次到位。
    // 之後筆數成長要改成分頁。
    const { data, error } = await supabase
      .from("places")
      .select("*")
      .order("region")
      .order("type")
      .limit(2000);
    if (error) throw error;
    cache = data;
    inflight = null;
    return data;
  })();
  return inflight;
}

export function usePlaces() {
  const [places, setPlaces] = useState(cache);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (cache) return;
    let alive = true;
    fetchAll()
      .then((d) => alive && (setPlaces(d), setLoading(false)))
      .catch((e) => alive && (setError(e), setLoading(false)));
    return () => { alive = false; };
  }, []);

  return { places: places || [], loading, error, reload: () => { cache = null; inflight = null; } };
}
