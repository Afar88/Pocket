import { createPublicClient, http, toFunctionSelector } from "viem";
import { celo } from "viem/chains";
const client = createPublicClient({ chain: celo, transport: http("https://forno.celo.org") });
const wallet = "0x3308329dc148d7ba1c49caff58fdf81dbdfcd048";
const code = await client.getCode({ address: wallet });
console.log("code len:", code ? code.length : 0);
// isValidSignature(bytes32,bytes) with a junk 65-byte sig, msg.sender = address(0)
const hash = "0x" + "11".repeat(32);
const sig = "0x" + "22".repeat(65);
try {
  const r = await client.readContract({ address: wallet, abi: [{ name: "isValidSignature", type: "function", stateMutability: "view", inputs: [{type:"bytes32"},{type:"bytes"}], outputs: [{type:"bytes4"}] }], functionName: "isValidSignature", args: [hash, sig] });
  console.log("eth_call result:", r);
} catch (e) { console.log("eth_call reverted:", String(e).slice(0, 300)); }
