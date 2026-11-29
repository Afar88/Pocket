const taker = "0x3308329dc148d7ba1c49caff58fdf81dbdfcd048";
const body = {
  chainId: 42220,
  sellToken: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  buyToken: "0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f",
  sellAmount: "1000000",
  taker,
  takerProof: { nonce: "0x" + "aa".repeat(32), issuedAt: Date.now(), signature: "0x" + "11".repeat(65) }
};
const r = await fetch("https://api.textilecredit.com/v2/rfq/request", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(75000)
});
console.log(r.status, await r.text());
