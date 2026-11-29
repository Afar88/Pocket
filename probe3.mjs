import { createPublicClient, http } from "viem";
import { celo } from "viem/chains";
const client = createPublicClient({ chain: celo, transport: http("https://forno.celo.org") });
const wallet = "0x3308329dc148d7ba1c49caff58fdf81dbdfcd048";
const code = await client.getCode({ address: wallet });
console.log("runtime:", code);
