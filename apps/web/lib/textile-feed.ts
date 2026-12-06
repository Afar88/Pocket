import type { TextileTicker } from "@pocket/core";

// One fetch of Textile's public USDT tickers, retried once. Returns null when
// the feed can't be reached, which callers report as "can't check right now".
export async function fetchTextileTickers(): Promise<TextileTicker[] | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch("https://api.textilecredit.com/tickers?base=USDT", {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000)
      });
      if (!response.ok) continue;
      const payload = await response.json() as TextileTicker[] | { data?: TextileTicker[] };
      return Array.isArray(payload) ? payload : payload.data ?? [];
    } catch { /* try once more */ }
  }
  return null;
}
