/**
 * Tiny ABI codec — only the types TaskMarketplace uses:
 *   uint256 / uint64 (BigInt), address, bytes32, string.
 * Zero dependencies so the app needs no build step. Layout follows the
 * Solidity ABI spec (head/tail encoding, 32-byte words).
 */
import { keccak256, toHex } from "./utils-keccak.js";

const WORD = 32;
const isDynamic = (t) => t === "string";

export const selector = (signature) => toHex(keccak256(signature).slice(0, 4));
export const topic = (signature) => toHex(keccak256(signature));

function hexToBytes(hex) {
  const h = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (h.length % 2) throw new Error("Odd-length hex");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function word(value) {
  const out = new Uint8Array(WORD);
  let v = BigInt(value);
  if (v < 0n) throw new Error("Negative value");
  for (let i = WORD - 1; i >= 0 && v > 0n; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  if (v > 0n) throw new Error("Value does not fit in 256 bits");
  return out;
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
}

function encodeStatic(type, value) {
  switch (type) {
    case "uint256":
    case "uint64":
    case "uint32":
    case "uint8": {
      const v = BigInt(value);
      const bits = BigInt(type.slice(4));
      if (v >= 1n << bits) throw new Error(`${type} overflow`);
      return word(v);
    }
    case "address": {
      if (!/^0x[0-9a-fA-F]{40}$/.test(value)) throw new Error("Invalid address");
      return concat([new Uint8Array(12), hexToBytes(value)]);
    }
    case "bytes32": {
      const b = hexToBytes(value);
      if (b.length !== 32) throw new Error("bytes32 must be 32 bytes");
      return b;
    }
    default:
      throw new Error(`Unsupported type ${type}`);
  }
}

function encodeString(value) {
  const bytes = new TextEncoder().encode(value);
  const padded = new Uint8Array(Math.ceil(bytes.length / WORD) * WORD);
  padded.set(bytes);
  return concat([word(bytes.length), padded]);
}

/** @returns {Uint8Array} encoded argument block (no selector) */
export function encodeArgs(types, values) {
  if (types.length !== values.length) throw new Error("Argument count mismatch");
  const headSize = types.length * WORD;
  const heads = [];
  const tails = [];
  let tailLen = 0;
  types.forEach((t, i) => {
    if (isDynamic(t)) {
      heads.push(word(headSize + tailLen));
      const enc = encodeString(values[i]);
      tails.push(enc);
      tailLen += enc.length;
    } else {
      heads.push(encodeStatic(t, values[i]));
    }
  });
  return concat([...heads, ...tails]);
}

/** @returns {string} 0x-prefixed calldata */
export function encodeCall(signature, types, values) {
  return toHex(concat([hexToBytes(selector(signature)), encodeArgs(types, values)]));
}

function readWord(bytes, offset) {
  if (offset + WORD > bytes.length) throw new Error("ABI decode: out of bounds");
  let v = 0n;
  for (let i = 0; i < WORD; i++) v = (v << 8n) | BigInt(bytes[offset + i]);
  return v;
}

/** Decode an argument block (event data or eth_call result). */
export function decodeArgs(types, data) {
  const bytes = typeof data === "string" ? hexToBytes(data) : data;
  return types.map((t, i) => {
    const slot = i * WORD;
    switch (t) {
      case "uint256":
      case "uint64":
      case "uint32":
      case "uint8":
        return readWord(bytes, slot);
      case "address":
        return "0x" + toHex(bytes.slice(slot + 12, slot + 32)).slice(2);
      case "bytes32":
        return toHex(bytes.slice(slot, slot + 32));
      case "string": {
        const start = Number(readWord(bytes, slot));
        const len = Number(readWord(bytes, start));
        if (start + WORD + len > bytes.length) throw new Error("ABI decode: string out of bounds");
        return new TextDecoder().decode(bytes.slice(start + WORD, start + WORD + len));
      }
      default:
        throw new Error(`Unsupported type ${t}`);
    }
  });
}

/** Decode an indexed topic (32-byte hex) of a static type. */
export function decodeTopic(type, hex) {
  const b = hexToBytes(hex);
  if (type === "address") return "0x" + toHex(b.slice(12)).slice(2);
  return readWord(b, 0);
}

export const addressTopic = (addr) => toHex(encodeStatic("address", addr));
export const uintTopic = (n) => toHex(word(n));
