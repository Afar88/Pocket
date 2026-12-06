import { NextResponse } from "next/server";
import { TEXTILE_TARGET_CURRENCY, textileRateAvailability } from "@pocket/core";
import { fetchTextileTickers } from "../../../lib/textile-feed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const currency = (new URL(request.url).searchParams.get("currency") || "").toUpperCase();
  if (!TEXTILE_TARGET_CURRENCY[currency]) return NextResponse.json({ error: "Unsupported Textile payout currency." }, { status: 400 });

  const tickers = await fetchTextileTickers();
  if (!tickers) return NextResponse.json({ error: "Textile rate feed is temporarily unavailable." }, { status: 502 });

  const state = textileRateAvailability(tickers, currency)!;
  const headers = { "Cache-Control": "no-store" };
  const asOf = new Date().toISOString();
  if (state.status === "live") {
    // Only a live maker bid is a usable rate.
    return NextResponse.json({ available: true, tickerId: state.tickerId, bid: state.bid, source: "bid", asOf }, { headers });
  }
  // Zero bid or no ticker: nobody is buying this currency on Textile right
  // now. Report it as paused rather than presenting the last trade as a rate.
  return NextResponse.json({
    available: false,
    reason: "no_buyers",
    ...(state.status === "paused" && state.tickerId ? { tickerId: state.tickerId } : {}),
    ...(state.status === "paused" && state.lastPrice ? { lastPrice: state.lastPrice } : {}),
    asOf
  }, { headers });
}
