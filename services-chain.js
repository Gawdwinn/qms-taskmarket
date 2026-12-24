/**
 * QMS Testnet access: JSON-RPC reads + EIP-1193 wallet writes.
 * All network values come from config.js (taken from docs.qms.finance).
 */
import { QMS_TESTNET } from "./config.js";

/* ───────────── JSON-RPC (reads, no wallet needed) ───────────── */
let rpcId = 1;

async function post(body, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(QMS_TESTNET.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`RPC returned HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("QMS RPC timed out");
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export async function rpc(method, params = []) {
  const j = await post({ jsonrpc: "2.0", id: rpcId++, method, params });
  if (j.error) throw Object.assign(new Error(j.error.message || "RPC error"), { code: j.error.code });
  return j.result;
}

/** Batch many calls into few HTTP requests. Results are in input order. */
export async function rpcBatch(calls, chunk = 40) {
  const out = [];
  for (let i = 0; i < calls.length; i += chunk) {
    const slice = calls.slice(i, i + chunk).map((c, n) => ({ jsonrpc: "2.0", id: n, method: c[0], params: c[1] || [] }));
    const res = await post(slice, 20000);
    if (!Array.isArray(res)) throw new Error("RPC did not return a batch response");
    const byId = new Map(res.map((r) => [r.id, r]));
    for (let n = 0; n < slice.length; n++) {
      const r = byId.get(n);
      if (!r || r.error) throw new Error(r?.error?.message || "Missing batch response");
      out.push(r.result);
    }
  }
  return out;
}

export const ethCall = (to, data) => rpc("eth_call", [{ to, data }, "latest"]);

/** Live network status for the home / network panels. */
export async function getNetworkStatus() {
  const started = performance.now();
  const [blockHex, chainHex] = await Promise.all([rpc("eth_blockNumber"), rpc("eth_chainId")]);
  const latencyMs = Math.round(performance.now() - started);
  const chainId = parseInt(chainHex, 16);
  return { block: parseInt(blockHex, 16), chainId, latencyMs, chainOk: chainId === QMS_TESTNET.chainId };
}

export async function hasContractCode(address) {
  const code = await rpc("eth_getCode", [address, "latest"]);
  return typeof code === "string" && code !== "0x" && code.length > 2;
}

export async function getBalance(address) {
  return BigInt(await rpc("eth_getBalance", [address, "latest"]));
}

/* ───────────── explorer links ───────────── */
export const txUrl = (hash) => `${QMS_TESTNET.explorerUrl}/tx/${hash}`;
export const addressUrl = (addr) => `${QMS_TESTNET.explorerUrl}/address/${addr}`;

/* ───────────── wallet (EIP-1193 / EIP-6963) ───────────── */
const found = new Map(); // uuid -> { info, provider }
let active = null; // { provider, info }
const walletListeners = new Set();
export const onWalletChange = (fn) => (walletListeners.add(fn), () => walletListeners.delete(fn));
const notify = () => walletListeners.forEach((fn) => fn(getWalletState()));

export const walletState = { account: "", chainId: 0, walletName: "" };
export const getWalletState = () => ({ ...walletState, connected: !!walletState.account, onQms: walletState.chainId === QMS_TESTNET.chainId });

export function discoverWallets() {
  if (typeof window === "undefined") return;
  window.addEventListener("eip6963:announceProvider", (e) => {
    const d = e.detail;
    if (d?.info?.uuid && d.provider) found.set(d.info.uuid, d);
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

/** Providers the user can pick from. Falls back to window.ethereum. */
export function listWallets() {
  const list = [...found.values()].map((d) => ({ id: d.info.uuid, name: d.info.name, icon: d.info.icon, provider: d.provider }));
  if (!list.length && typeof window !== "undefined" && window.ethereum) {
    list.push({ id: "injected", name: window.ethereum.isMetaMask ? "MetaMask" : window.ethereum.isRabby ? "Rabby" : "Browser wallet", icon: "", provider: window.ethereum });
  }
  return list;
}

function bind(provider) {
  if (provider.__qmsBound) return;
  provider.__qmsBound = true;
  provider.on?.("accountsChanged", (accs) => {
    walletState.account = accs?.[0] || "";
    if (!walletState.account) active = null;
    notify();
  });
  provider.on?.("chainChanged", (hex) => {
    walletState.chainId = parseInt(hex, 16);
    notify();
  });
}

/** silent=true re-attaches to an already-authorised wallet without prompting. */
export async function connectWallet(entry, { silent = false } = {}) {
  if (!entry?.provider) throw new Error("No wallet found.");
  const provider = entry.provider;
  let accounts;
  try {
    accounts = await provider.request({ method: silent ? "eth_accounts" : "eth_requestAccounts" });
  } catch (e) {
    throw new Error(e?.code === 4001 ? "Connection request was rejected." : e?.message || "Could not connect wallet.");
  }
  if (!accounts?.length) {
    if (silent) return null;
    throw new Error("The wallet returned no accounts.");
  }
  active = { provider, info: entry };
  bind(provider);
  walletState.account = accounts[0];
  walletState.walletName = entry.name;
  walletState.chainId = parseInt(await provider.request({ method: "eth_chainId" }), 16);
  notify();
  return getWalletState();
}

export function disconnectWallet() {
  active = null;
  walletState.account = "";
  walletState.chainId = 0;
  walletState.walletName = "";
  notify();
}

const NOT_AUTHORISED = "Your wallet has not authorised this site yet. Tap Connect wallet again and approve it (in MetaMask: Settings → Connected sites).";

/**
 * Wallets can forget a site's permission (locked, account switched, browser restarted) while the page
 * still remembers the account. Re-confirm before every transaction: no popup if already authorised.
 */
async function ensureAuthorized() {
  let accs;
  try {
    accs = await active.provider.request({ method: "eth_requestAccounts" });
  } catch (e) {
    throw new Error(e?.code === 4001 ? "Connection request was rejected." : e?.code === 4100 ? NOT_AUTHORISED : e?.message || "Could not connect wallet.");
  }
  if (!accs?.length) throw new Error(NOT_AUTHORISED);
  if (accs[0].toLowerCase() !== String(walletState.account).toLowerCase()) { walletState.account = accs[0]; notify(); }
  return accs[0];
}

/** Switch the wallet to QMS Testnet, adding it first if the wallet doesn't know it. */
export async function ensureQmsNetwork() {
  if (!active) throw new Error("Connect a wallet first.");
  await ensureAuthorized();
  const p = active.provider;
  const current = parseInt(await p.request({ method: "eth_chainId" }), 16);
  if (current === QMS_TESTNET.chainId) {
    walletState.chainId = current;
    notify();
    return;
  }
  try {
    await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: QMS_TESTNET.chainIdHex }] });
  } catch (e) {
    const unknown = e?.code === 4902 || e?.code === -32603 || /unrecognized|not added|unknown chain/i.test(e?.message || "");
    if (!unknown) throw new Error(e?.code === 4001 ? "Network switch was rejected." : e?.code === 4100 ? NOT_AUTHORISED : e?.message || "Could not switch network.");
    await p.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: QMS_TESTNET.chainIdHex,
        chainName: QMS_TESTNET.name,
        nativeCurrency: QMS_TESTNET.currency,
        rpcUrls: [QMS_TESTNET.rpcUrl],
        blockExplorerUrls: [QMS_TESTNET.explorerUrl],
      }],
    });
  }
  walletState.chainId = parseInt(await p.request({ method: "eth_chainId" }), 16);
  if (walletState.chainId !== QMS_TESTNET.chainId) throw new Error("Wallet is still on a different network.");
  notify();
}

const hex = (n) => "0x" + BigInt(n).toString(16);

/**
 * Send a transaction. Following docs.qms.finance/for-developers/evm-compatibility:
 *  - gas limit = estimate + 20%
 *  - maxFeePerGas = 2 × next base fee + priority fee (block time is probabilistic)
 * Returns the tx hash; use waitForReceipt() to confirm.
 */
export async function sendTransaction({ to, data, value = 0n }) {
  if (!active) throw new Error("Connect a wallet first.");
  await ensureQmsNetwork();
  const from = walletState.account;

  const [estimate, block, tip] = await Promise.all([
    rpc("eth_estimateGas", [{ from, to, data, value: hex(value) }]).catch((e) => {
      throw new Error(cleanRevert(e.message));
    }),
    rpc("eth_getBlockByNumber", ["latest", false]),
    rpc("eth_maxPriorityFeePerGas").catch(() => "0x3b9aca00"),
  ]);
  const gas = (BigInt(estimate) * 120n) / 100n;
  const base = BigInt(block.baseFeePerGas || "0x0");
  const priority = BigInt(tip);

  try {
    return await active.provider.request({
      method: "eth_sendTransaction",
      params: [{ from, to, data, value: hex(value), gas: hex(gas), maxFeePerGas: hex(base * 2n + priority), maxPriorityFeePerGas: hex(priority) }],
    });
  } catch (e) {
    throw new Error(e?.code === 4001 ? "Transaction was rejected in your wallet." : e?.code === 4100 ? NOT_AUTHORISED : cleanRevert(e?.message || "Transaction failed."));
  }
}

export function cleanRevert(msg = "") {
  const m = /execution reverted:?\s*(.*)/i.exec(msg);
  if (m) return m[1] ? `Contract rejected the action: ${m[1].replace(/["']/g, "").split("\n")[0]}` : "The contract rejected this action.";
  if (/insufficient funds/i.test(msg)) return "Not enough QMS to cover the reward and gas. Use the faucet for test QMS.";
  return msg.split("\n")[0].slice(0, 220);
}

/** Poll for a receipt. QMS block time targets 10s, so allow ~3 minutes. */
export async function waitForReceipt(hash, { timeoutMs = 180000, intervalMs = 3000 } = {}) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const r = await rpc("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r) {
      if (r.status === "0x1") return r;
      throw new Error("Transaction reverted on-chain. See the explorer for details.");
    }
    await new Promise((res) => setTimeout(res, intervalMs));
  }
  throw new Error("Timed out waiting for confirmation. The transaction may still confirm; check the explorer.");
}
