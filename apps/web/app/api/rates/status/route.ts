import { NextResponse } from "next/server";
import { TEXTILE_TARGET_CURRENCY, textileRateAvailability } from "@pocket/core";
import { fetchTextileTickers } from "../../../../lib/textile-feed";

export const dynamic = "force-dynamic";

// Availability of every Textile payout currency from one tickers fetch, for
// the currency picker. USDT payouts never touch Textile, so they aren't here.
// The picker polls every 20s from every open tab, so share one Textile fetch
// per 10s across all visitors instead of hitting Textile once per tab.
const STATUS_CACHE_MS = 10_000;
let cached: { at: number; tickers: Awaited<ReturnType<typeof fetchTextileTickers>> } | null = null;

export async function GET() {
  let tickers = cached && Date.now() - cached.at < STATUS_CACHE_MS ? cached.tickers : null;
  if (!tickers) {
    tickers = await fetchTextileTickers();
    if (tickers) cached = { at: Date.now(), tickers };
  }
  const asOf = new Date().toISOString();
  const headers = { "Cache-Control": "no-store" };
  if (!tickers) return NextResponse.json({ error: "Textile rate feed is temporarily unavailable.", asOf }, { status: 502, headers });
  const currencies: Record<string, { available: boolean; bid?: string; reason?: "no_buyers"; lastPrice?: string }> = {};
  for (const code of Object.keys(TEXTILE_TARGET_CURRENCY)) {
    const state = textileRateAvailability(tickers, code)!;
    if (state.status === "live") currencies[code] = { available: true, bid: state.bid };
    else if (state.status === "paused") currencies[code] = { available: false, reason: "no_buyers", ...(state.lastPrice ? { lastPrice: state.lastPrice } : {}) };
  }
  return NextResponse.json({ currencies, asOf }, { headers });
}
