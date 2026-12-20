/**
 * Network + app configuration.
 *
 * Every QMS value below comes from the official docs:
 *   https://docs.qms.finance/for-developers/network-and-rpc/
 *   https://docs.qms.finance/onboarding/add-qms-network/
 * Do not edit them by hand without re-checking the docs.
 */
export const QMS_TESTNET = Object.freeze({
  chainId: 19480,
  chainIdHex: "0x4c18",
  name: "QMS Testnet",
  rpcUrl: "https://rpc.testnet.qms.finance",
  explorerUrl: "https://testnet.qmsscan.io",
  faucetUrl: "https://faucet.testnet.qms.finance",
  statusUrl: "https://status.testnet.qms.finance",
  docsUrl: "https://docs.qms.finance",
  blockTimeSeconds: 10, // target, probabilistic (proof-of-useful-work)
  currency: Object.freeze({ name: "QMS", symbol: "QMS", decimals: 18 }),
});

/**
 * The deployed TaskMarketplace contract.
 *
 * There is NO deployed address yet — the contract in /contracts has not been
 * deployed by the project author. Until an address is set (here, or at runtime
 * from the "Network" panel, which stores it in this browser only), every
 * on-chain feature is disabled and the app runs in local-prototype mode.
 */
export const DEPLOYED_CONTRACT = Object.freeze({
  address: "0xcCdE64031D8aF5FcfAED1ccD60Fa24808a0a1D78", // e.g. "0x…" after you deploy contracts/TaskMarketplace.sol
  deployBlock: 0, // block number of the deployment tx (speeds up log queries)
});

/** Add a category here and it appears everywhere (forms, filters, dashboards). */
export const CATEGORIES = Object.freeze([
  "Portfolio Optimization",
  "Vehicle Routing",
  "Scheduling",
  "Resource Allocation",
  "QUBO Formulation",
  "Other",
]);

export const REWARD_ASSETS = Object.freeze(["QMS", "Other (agreed off-chain)"]);

export const LIMITS = Object.freeze({
  titleMax: 120,
  descriptionMin: 20,
  descriptionMax: 4000,
  fieldMax: 1500,
  solutionMin: 20,
  solutionMax: 4000,
  // contract-side byte caps (see TaskMarketplace.sol)
  detailsBytesMax: 8000,
  contentBytesMax: 8000,
});

export const STORAGE_KEYS = Object.freeze({
  state: "qmsTaskMarket.v2",
  localId: "qmsTaskMarket.localId",
  contract: "qmsTaskMarket.contract",
  wallet: "qmsTaskMarket.lastWallet",
  // legacy keys from the first prototype (migrated once, never deleted)
  legacyTasks: "qmsTaskMarketTasks",
  legacySolutions: "qmsTaskMarketSolutions",
  legacyAccepted: "qmsTaskMarketAcceptedSolutions",
});
