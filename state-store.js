/**
 * Data layer.
 *
 * Two sources of truth, never mixed up:
 *   - "local"  : this browser only (localStorage). Used when no contract is configured
 *                or when the user chooses not to publish on-chain.
 *   - "chain"  : read from the deployed TaskMarketplace contract on QMS Testnet.
 *
 * Every record carries `source`, and the UI always shows which one it is.
 * Local operations are NEVER presented as blockchain transactions.
 */
import { STORAGE_KEYS, CATEGORIES } from "./config.js";
import { uid, formatUnits, parseUnits } from "./utils-format.js";

export const STATUS = Object.freeze({ OPEN: "Open", IN_PROGRESS: "In Progress", COMPLETED: "Completed", CANCELLED: "Cancelled" });
export const SUB_STATUS = Object.freeze({ PENDING: "pending", SHORTLISTED: "shortlisted", REJECTED: "rejected", ACCEPTED: "accepted" });

/* ---------- safe storage (works in private mode / node tests) ---------- */
const memory = new Map();
export const storage = {
  get(key) {
    try {
      const v = globalThis.localStorage?.getItem(key);
      return v === undefined ? memory.get(key) ?? null : v;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key, value) {
    try {
      globalThis.localStorage.setItem(key, value);
    } catch {
      memory.set(key, value);
    }
  },
};

/* ---------- state ---------- */
const local = { challenges: [], submissions: [] };
let remote = { challenges: [], submissions: [] };
const listeners = new Set();

export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn());

/* ---------- persistence + migration ---------- */
const SAMPLES = [
  { title: "Optimize delivery routes", category: "Vehicle Routing", description: "Explore ways to find efficient delivery routes while reducing travel distance and operational costs.", rewardAmount: "50" },
  { title: "Portfolio allocation strategy", category: "Portfolio Optimization", description: "Find a better way to distribute capital across multiple assets while balancing risk and potential returns.", rewardAmount: "75" },
  { title: "Workforce scheduling", category: "Scheduling", description: "Explore an efficient employee scheduling approach that accounts for availability and operational needs.", rewardAmount: "40" },
];

function blankChallenge(over) {
  return {
    key: `local:${uid()}`, source: "local", sample: false,
    title: "", category: "Other", description: "", objective: "", inputData: "", constraints: "", expectedOutput: "",
    deadline: "", rewardAsset: "QMS", rewardAmount: "", rewardWei: "0",
    creator: "local", createdAt: Date.now(), txHash: "", ...over,
  };
}

function migrateLegacy() {
  const parse = (k) => { try { const v = JSON.parse(storage.get(k) || "null"); return Array.isArray(v) ? v : null; } catch { return null; } };
  const tasks = parse(STORAGE_KEYS.legacyTasks);
  if (!tasks) return null;
  const sols = parse(STORAGE_KEYS.legacySolutions) || [];
  const acc = parse(STORAGE_KEYS.legacyAccepted) || [];
  const idMap = new Map();
  const challenges = tasks.filter((t) => t && t.title).map((t) => {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(\S.*)?$/.exec(String(t.reward || ""));
    const c = blankChallenge({
      title: String(t.title).slice(0, 120),
      category: CATEGORIES.includes(t.category) ? t.category : "Other",
      description: String(t.description || ""),
      rewardAmount: m ? m[1] : "",
      rewardAsset: !m || /^qms$/i.test((m[2] || "").trim()) ? "QMS" : "Other (agreed off-chain)",
      createdAt: Number(t.id) > 1e12 ? Number(t.id) : Date.now(),
      sample: false,
    });
    idMap.set(t.id, c.key);
    return c;
  });
  const submissions = sols.filter((s) => idMap.has(s.taskId)).map((s) => {
    const accepted = acc.some((a) => a.taskId === s.taskId && a.submittedAt === s.submittedAt);
    return {
      key: `local:${uid()}`, source: "local", challengeKey: idMap.get(s.taskId), solver: "local",
      content: String(s.solution || ""), submittedAt: Date.parse(s.submittedAt) || Date.now(),
      status: accepted ? SUB_STATUS.ACCEPTED : SUB_STATUS.PENDING, txHash: "",
    };
  });
  return { challenges, submissions };
}

export function loadLocal() {
  let data = null;
  try { data = JSON.parse(storage.get(STORAGE_KEYS.state) || "null"); } catch { data = null; }
  if (!data || !Array.isArray(data.challenges) || !Array.isArray(data.submissions)) {
    data = migrateLegacy();
    if (!data) data = { challenges: SAMPLES.map((s) => blankChallenge({ ...s, sample: true })), submissions: [] };
  }
  local.challenges = data.challenges;
  local.submissions = data.submissions;
  saveLocal();
  emit();
}

function saveLocal() {
  storage.set(STORAGE_KEYS.state, JSON.stringify({ version: 2, challenges: local.challenges, submissions: local.submissions }));
}

/* ---------- derived ---------- */
export function deriveLocalStatus(challenge, subs) {
  if (subs.some((s) => s.status === SUB_STATUS.ACCEPTED)) return STATUS.COMPLETED;
  if (subs.some((s) => s.status === SUB_STATUS.SHORTLISTED)) return STATUS.IN_PROGRESS;
  return STATUS.OPEN;
}

export function rewardNumber(c) {
  if (c.source === "chain") return Number(formatUnits(c.rewardWei || "0"));
  const n = parseFloat(c.rewardAmount);
  return Number.isFinite(n) ? n : 0;
}

export function rewardLabel(c) {
  if (c.source === "chain") {
    return BigInt(c.rewardWei || "0") > 0n ? `${formatUnits(c.rewardWei)} QMS` : "No escrow";
  }
  if (!c.rewardAmount) return "To be discussed";
  return c.rewardAsset === "QMS" ? `${c.rewardAmount} QMS` : `${c.rewardAmount} (off-chain)`;
}

export const isEscrowed = (c) => c.source === "chain" && BigInt(c.rewardWei || "0") > 0n && (c.status === STATUS.OPEN || c.status === STATUS.IN_PROGRESS);

export function getAllChallenges() {
  const subsByKey = new Map();
  for (const s of local.submissions) (subsByKey.get(s.challengeKey) || subsByKey.set(s.challengeKey, []).get(s.challengeKey)).push(s);
  const localOut = local.challenges.map((c) => ({ ...c, status: deriveLocalStatus(c, subsByKey.get(c.key) || []) }));
  return [...remote.challenges, ...localOut];
}
export const getChallenge = (key) => getAllChallenges().find((c) => c.key === key) || null;
export const getSubmissions = (key) =>
  [...remote.submissions, ...local.submissions].filter((s) => s.challengeKey === key).sort((a, b) => a.submittedAt - b.submittedAt);
export const getAllSubmissions = () => [...remote.submissions, ...local.submissions];
export const submissionCount = (key) => getSubmissions(key).length;

/** Ownership: local records belong to this browser; chain records to the wallet address. */
export const isMyChallenge = (c, wallet) => c.source === "local" || (!!wallet && c.creator.toLowerCase() === wallet.toLowerCase());
export const isMySubmission = (s, wallet) => s.source === "local" || (!!wallet && s.solver.toLowerCase() === wallet.toLowerCase());

/* ---------- search / filter / sort ---------- */
export function queryChallenges(list, f = {}, submissionsOf = submissionCount) {
  const q = (f.search || "").trim().toLowerCase();
  let out = list.filter((c) => {
    if (q && !`${c.title} ${c.description} ${c.category}`.toLowerCase().includes(q)) return false;
    if (f.category && f.category !== "all" && c.category !== f.category) return false;
    if (f.status && f.status !== "all" && c.status !== f.status) return false;
    if (f.reward === "escrowed" && !isEscrowed(c)) return false;
    if (f.reward === "with" && rewardNumber(c) <= 0) return false;
    if (f.source && f.source !== "all" && c.source !== f.source) return false;
    if (f.hasSubmissions && submissionsOf(c.key) === 0) return false;
    return true;
  });
  const by = {
    newest: (a, b) => b.createdAt - a.createdAt,
    oldest: (a, b) => a.createdAt - b.createdAt,
    reward: (a, b) => rewardNumber(b) - rewardNumber(a),
    submissions: (a, b) => submissionsOf(b.key) - submissionsOf(a.key),
    deadline: (a, b) => (a.deadline ? Date.parse(a.deadline) : Infinity) - (b.deadline ? Date.parse(b.deadline) : Infinity),
  }[f.sort || "newest"];
  return out.sort(by);
}

/* ---------- local mutations ---------- */
export function createLocalChallenge(input) {
  const c = blankChallenge({ ...input, source: "local", sample: false });
  local.challenges.unshift(c);
  saveLocal(); emit();
  return c;
}

export function updateLocalChallenge(key, input) {
  const c = local.challenges.find((x) => x.key === key);
  if (!c) throw new Error("Challenge not found");
  Object.assign(c, input, { key: c.key, source: "local", createdAt: c.createdAt, sample: false }); // id + submissions preserved
  saveLocal(); emit();
  return c;
}

export function deleteLocalChallenge(key) {
  local.challenges = local.challenges.filter((c) => c.key !== key);
  local.submissions = local.submissions.filter((s) => s.challengeKey !== key); // cascade
  saveLocal(); emit();
}

export function createLocalSubmission(challengeKey, content) {
  const c = local.challenges.find((x) => x.key === challengeKey);
  if (!c) throw new Error("Challenge not found");
  const status = deriveLocalStatus(c, getSubmissions(challengeKey));
  if (status === STATUS.COMPLETED) throw new Error("This challenge is already completed.");
  const s = { key: `local:${uid()}`, source: "local", challengeKey, solver: "local", content, submittedAt: Date.now(), status: SUB_STATUS.PENDING, txHash: "" };
  local.submissions.push(s);
  saveLocal(); emit();
  return s;
}

export function reviewLocalSubmission(subKey, action) {
  const s = local.submissions.find((x) => x.key === subKey);
  if (!s) throw new Error("Submission not found");
  const siblings = local.submissions.filter((x) => x.challengeKey === s.challengeKey);
  if (siblings.some((x) => x.status === SUB_STATUS.ACCEPTED)) throw new Error("A solution was already accepted.");
  if (action === "shortlist") {
    if (s.status !== SUB_STATUS.PENDING) throw new Error("Only pending submissions can be shortlisted.");
    s.status = SUB_STATUS.SHORTLISTED;
  } else if (action === "reject") {
    if (![SUB_STATUS.PENDING, SUB_STATUS.SHORTLISTED].includes(s.status)) throw new Error("This submission can't be rejected.");
    s.status = SUB_STATUS.REJECTED;
  } else if (action === "accept") {
    if (![SUB_STATUS.PENDING, SUB_STATUS.SHORTLISTED].includes(s.status)) throw new Error("This submission can't be accepted.");
    s.status = SUB_STATUS.ACCEPTED; // only one accepted per challenge (guarded above)
  } else throw new Error("Unknown action");
  saveLocal(); emit();
}

/* ---------- remote ---------- */
export function setRemote(data) { remote = data; emit(); }
export function clearRemote() { remote = { challenges: [], submissions: [] }; emit(); }
export const hasRemote = () => remote.challenges.length > 0;

/* ---------- dashboards ---------- */
export function clientStats(wallet) {
  const mine = getAllChallenges().filter((c) => isMyChallenge(c, wallet));
  const keys = new Set(mine.map((c) => c.key));
  const subs = getAllSubmissions().filter((s) => keys.has(s.challengeKey));
  return {
    mine,
    total: mine.length,
    open: mine.filter((c) => c.status === STATUS.OPEN).length,
    inProgress: mine.filter((c) => c.status === STATUS.IN_PROGRESS).length,
    completed: mine.filter((c) => c.status === STATUS.COMPLETED).length,
    submissions: subs.length,
    accepted: subs.filter((s) => s.status === SUB_STATUS.ACCEPTED).length,
  };
}

export function solverStats(wallet) {
  const all = getAllChallenges();
  const mySubs = getAllSubmissions().filter((s) => isMySubmission(s, wallet));
  const challengeOf = new Map(all.map((c) => [c.key, c]));
  return {
    mySubs,
    challengeOf,
    available: all.filter((c) => c.status === STATUS.OPEN && !(c.source === "chain" && isMyChallenge(c, wallet))).length,
    submitted: mySubs.length,
    pending: mySubs.filter((s) => s.status === SUB_STATUS.PENDING || s.status === SUB_STATUS.SHORTLISTED).length,
    accepted: mySubs.filter((s) => s.status === SUB_STATUS.ACCEPTED).length,
    rejected: mySubs.filter((s) => s.status === SUB_STATUS.REJECTED).length,
    completed: new Set(mySubs.filter((s) => s.status === SUB_STATUS.ACCEPTED).map((s) => s.challengeKey)).size,
  };
}

export { parseUnits };
