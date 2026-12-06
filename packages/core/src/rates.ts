// Textile rate availability: decides whether a payout currency can be filled
// right now. Pure functions, shared by the web API routes and the web UI, and
// covered by unit tests in apps/agent/tests/rate-availability.test.ts.
//
// A currency is "live" only when a Textile maker is bidding (bid > 0). A zero
// bid or a missing ticker means nobody is buying that currency right now, so
// the app pauses it ("no_buyers") instead of showing a stale last trade. When
// the ticker feed itself can't be reached the state is "unknown": the app
// can't check, which is not the same as the currency being dead.

// Textile lists some corridors under wrapped-token names (WARS, WBRL), so
// each payout currency checks every name it trades under.
export const TEXTILE_TARGET_CURRENCY: Readonly<Record<string, readonly string[]>> = {
  NGN: ["NGN", "CNGN"], ARS: ["WARS", "ARS"], BRL: ["WBRL", "BRL", "BRLA"], MXN: ["WMXN", "MXN"],
  COP: ["WCOP", "COP"], COPM: ["COPM", "COP"],
  IDR: ["IDR", "IDRX"], GBP: ["VGBP", "GBP"], CHF: ["VCHF", "CHF"]
};

export type TextileTicker = {
  ticker_id?: string;
  base_currency?: string;
  target_currency?: string;
  bid?: string;
  last_price?: string;
};

export type RateAvailability =
  | { status: "live"; tickerId: string; bid: string }
  | { status: "paused"; reason: "no_buyers"; tickerId?: string; lastPrice?: string }
  | { status: "unknown"; reason: "feed_unavailable" };

function positive(value: string | undefined): boolean {
  const n = Number(value || "0");
  return Number.isFinite(n) && n > 0;
}

/**
 * Availability of one payout currency from Textile's USDT tickers.
 * `tickers === null` means the feed could not be fetched (unknown).
 * Returns `undefined` for a currency Textile doesn't carry for Pocket.
 */
export function textileRateAvailability(
  tickers: readonly TextileTicker[] | null,
  currencyCode: string
): RateAvailability | undefined {
  const targets = TEXTILE_TARGET_CURRENCY[currencyCode.toUpperCase()];
  if (!targets) return undefined;
  if (!tickers) return { status: "unknown", reason: "feed_unavailable" };
  const matches = tickers.filter((item) =>
    item.base_currency?.toUpperCase() === "USDT" && targets.includes((item.target_currency || "").toUpperCase()));
  const withBid = matches.find((item) => positive(item.bid));
  if (withBid) {
    return { status: "live", tickerId: withBid.ticker_id || ("USDT_" + withBid.target_currency), bid: withBid.bid as string };
  }
  const withLast = matches.find((item) => positive(item.last_price));
  const paused: RateAvailability = { status: "paused", reason: "no_buyers" };
  const ref = withLast ?? matches[0];
  if (ref) paused.tickerId = ref.ticker_id || ("USDT_" + ref.target_currency);
  if (withLast) paused.lastPrice = withLast.last_price as string;
  return paused;
}

export type CurrencyAvailability = "live" | "paused" | "unknown";

/**
 * How the web UI reads a /api/rates or /api/rates/status entry.
 * A non-OK HTTP status (feed down, timeout) is "unknown", never "paused".
 */
export function availabilityFromRateResponse(httpOk: boolean, body: unknown): CurrencyAvailability {
  if (!httpOk || !body || typeof body !== "object") return "unknown";
  const record = body as { available?: unknown; bid?: unknown };
  if (record.available === false) return "paused";
  if (record.available === true && typeof record.bid === "string" && positive(record.bid)) return "live";
  return "unknown";
}
