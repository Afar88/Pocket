import { describe, expect, it } from "vitest";
import { availabilityFromRateResponse, textileRateAvailability, type TextileTicker } from "@pocket/core";

const ticker = (target: string, bid: string, last?: string): TextileTicker => ({
  ticker_id: "USDT_" + target, base_currency: "USDT", target_currency: target, bid, ...(last ? { last_price: last } : {})
});

describe("textileRateAvailability", () => {
  it("is live when a maker bids (bid > 0)", () => {
    expect(textileRateAvailability([ticker("NGN", "1442.5", "1440")], "NGN"))
      .toEqual({ status: "live", tickerId: "USDT_NGN", bid: "1442.5" });
  });

  it("checks every name a currency trades under (wrapped tokens)", () => {
    expect(textileRateAvailability([ticker("WARS", "1741.2")], "ARS"))
      .toEqual({ status: "live", tickerId: "USDT_WARS", bid: "1741.2" });
  });

  it("is paused when the bid is 0, keeping the last trade only as a reference", () => {
    expect(textileRateAvailability([ticker("COP", "0", "3875.1")], "COP"))
      .toEqual({ status: "paused", reason: "no_buyers", tickerId: "USDT_COP", lastPrice: "3875.1" });
  });

  it("is paused when the bid is 0 and there is no last trade", () => {
    expect(textileRateAvailability([ticker("MXN", "0")], "MXN"))
      .toEqual({ status: "paused", reason: "no_buyers", tickerId: "USDT_MXN" });
  });

  it("is paused when Textile lists no ticker for the currency", () => {
    expect(textileRateAvailability([ticker("NGN", "1442.5")], "COP"))
      .toEqual({ status: "paused", reason: "no_buyers" });
    expect(textileRateAvailability([], "BRL")).toEqual({ status: "paused", reason: "no_buyers" });
  });

  it("ignores tickers quoted against another base currency", () => {
    const other = { ...ticker("COP", "4000"), base_currency: "USDC" };
    expect(textileRateAvailability([other], "COP")?.status).toBe("paused");
  });

  it("treats garbage bids as no bid", () => {
    expect(textileRateAvailability([ticker("IDR", "NaN")], "IDR")?.status).toBe("paused");
  });

  it("is unknown (not paused) when the ticker feed is down", () => {
    expect(textileRateAvailability(null, "COP")).toEqual({ status: "unknown", reason: "feed_unavailable" });
  });

  it("returns undefined for a currency Textile doesn't carry", () => {
    expect(textileRateAvailability([ticker("NGN", "1")], "EUR")).toBeUndefined();
  });

  it("is case-insensitive on the currency code", () => {
    expect(textileRateAvailability([ticker("NGN", "1442.5")], "ngn")?.status).toBe("live");
  });
});

describe("availabilityFromRateResponse", () => {
  it("reads a live /api/rates body", () => {
    expect(availabilityFromRateResponse(true, { available: true, bid: "1442.5", source: "bid" })).toBe("live");
  });
  it("reads a paused body", () => {
    expect(availabilityFromRateResponse(true, { available: false, reason: "no_buyers", lastPrice: "3875" })).toBe("paused");
  });
  it("treats a feed-down response (502) as unknown, never paused", () => {
    expect(availabilityFromRateResponse(false, { error: "Textile rate feed is temporarily unavailable." })).toBe("unknown");
  });
  it("treats malformed bodies as unknown", () => {
    expect(availabilityFromRateResponse(true, null)).toBe("unknown");
    expect(availabilityFromRateResponse(true, { available: true, bid: "0" })).toBe("unknown");
  });
});
