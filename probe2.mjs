import { createPublicClient, http } from "viem";
import { celo } from "viem/chains";
const client = createPublicClient({ chain: celo, transport: http("https://forno.celo.org") });
const wallet = "0x3308329dc148d7ba1c49caff58fdf81dbdfcd048";
const hash = "0x" + "11".repeat(32);
const sig = "0x" + "22".repeat(65);
const abi = [{ name: "isValidSignature", type: "function", stateMutability: "view", inputs: [{type:"bytes32"},{type:"bytes"}], outputs: [{type:"bytes4"}] }];
for (const [name, from] of [["zero", undefined], ["reactor", "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3"], ["random", "0x1111111111111111111111111111111111111111"]]) {
  try {
    const r = await client.readContract({ address: wallet, abi, functionName: "isValidSignature", args: [hash, sig], account: from });
    console.log(name, "->", r);
  } catch (e) { console.log(name, "revert:", String(e).match(/0x[0-9a-f]{8}/)?.[0]); }
}
