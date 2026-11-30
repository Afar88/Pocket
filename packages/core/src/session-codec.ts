import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

/**
 * Pocket stores each agent session onchain (PocketRegistry.approveAgent).
 * Compressing it roughly halves the bytes written, which keeps the write well
 * inside Altana's relay gas limit. Old uncompressed JSON still decodes.
 */
const PREFIX = "z1:";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return typeof btoa === "function" ? btoa(binary) : Buffer.from(binary, "binary").toString("base64");
}

function fromBase64(text: string): Uint8Array {
  const binary = typeof atob === "function" ? atob(text) : Buffer.from(text, "base64").toString("binary");
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function encodeSession(json: string): string {
  return PREFIX + toBase64(deflateSync(strToU8(json), { level: 9 }));
}

export function decodeSession(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored;
  return strFromU8(inflateSync(fromBase64(stored.slice(PREFIX.length))));
}
