/** Mutable UI context shared by pages and actions. Not persisted. */
export const ctx = {
  wallet: "", // connected address ("" when none)
  walletState: { account: "", chainId: 0, walletName: "", connected: false, onQms: false },
  net: { state: "loading", block: 0, latencyMs: 0, chainOk: true },
  chain: { status: "idle", error: "", address: "" }, // idle | loading | ok | error
  filters: { search: "", category: "all", status: "all", reward: "all", sort: "newest", hasSubmissions: false },
  dashTab: "client",
};

export const DEFAULT_FILTERS = Object.freeze({ search: "", category: "all", status: "all", reward: "all", sort: "newest", hasSubmissions: false });
