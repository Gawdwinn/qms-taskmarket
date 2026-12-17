/**
 * TaskMarketplace contract bindings (see contracts/TaskMarketplace.sol).
 * Signatures here MUST match the Solidity file exactly; tests/run.mjs pins the selectors.
 */
import { STORAGE_KEYS, DEPLOYED_CONTRACT } from "./config.js";
import { storage, STATUS, SUB_STATUS } from "./state-store.js";
import { encodeCall, decodeArgs } from "./services-abi.js";
import { rpcBatch, ethCall, hasContractCode, sendTransaction, waitForReceipt } from "./services-chain.js";
import { detailsPayload, submissionContent } from "./utils-validate.js";

export const SIGS = Object.freeze({
  createChallenge: ["createChallenge(string,string,string,uint64)", ["string", "string", "string", "uint64"]],
  submitSolution: ["submitSolution(uint256,string)", ["uint256", "string"]],
  shortlistSubmission: ["shortlistSubmission(uint256,uint256)", ["uint256", "uint256"]],
  rejectSubmission: ["rejectSubmission(uint256,uint256)", ["uint256", "uint256"]],
  acceptSubmission: ["acceptSubmission(uint256,uint256)", ["uint256", "uint256"]],
  cancelChallenge: ["cancelChallenge(uint256)", ["uint256"]],
  challengeCount: ["challengeCount()", []],
  getChallengeCore: ["getChallengeCore(uint256)", ["uint256"]],
  getChallengeText: ["getChallengeText(uint256)", ["uint256"]],
  getSubmissionCore: ["getSubmissionCore(uint256,uint256)", ["uint256", "uint256"]],
  getSubmissionContent: ["getSubmissionContent(uint256,uint256)", ["uint256", "uint256"]],
});

const call = (name, values = []) => encodeCall(SIGS[name][0], SIGS[name][1], values);
const CHALLENGE_STATUS = [STATUS.OPEN, STATUS.IN_PROGRESS, STATUS.COMPLETED, STATUS.CANCELLED];
const SUB_STATUSES = [SUB_STATUS.PENDING, SUB_STATUS.SHORTLISTED, SUB_STATUS.REJECTED, SUB_STATUS.ACCEPTED];
const MAX_LOAD = 150;

export const isAddress = (a) => /^0x[0-9a-fA-F]{40}$/.test(a || "");

/* ---------- configured address ---------- */
export function getContractAddress() {
  const saved = storage.get(STORAGE_KEYS.contract);
  if (isAddress(saved)) return saved;
  return isAddress(DEPLOYED_CONTRACT.address) ? DEPLOYED_CONTRACT.address : "";
}
export const setContractAddress = (addr) => storage.set(STORAGE_KEYS.contract, addr || "");

export async function verifyContract(addr) {
  if (!isAddress(addr)) throw new Error("That is not a valid address.");
  if (!(await hasContractCode(addr))) throw new Error("No contract code at that address on QMS Testnet.");
  // confirm it speaks our ABI
  try {
    decodeArgs(["uint256"], await ethCall(addr, call("challengeCount")));
  } catch {
    throw new Error("That contract does not look like TaskMarketplace (challengeCount() failed).");
  }
}

/* ---------- reads ---------- */
function parseDetails(text) {
  try {
    const o = JSON.parse(text);
    if (o && typeof o === "object") return o;
  } catch {}
  return { description: String(text) };
}

export async function loadFromChain(addr) {
  const [countHex] = await rpcBatch([["eth_call", [{ to: addr, data: call("challengeCount") }, "latest"]]]);
  const count = Math.min(Number(decodeArgs(["uint256"], countHex)[0]), MAX_LOAD);
  if (count === 0) return { challenges: [], submissions: [] };

  const ids = Array.from({ length: count }, (_, i) => i);
  const ccalls = ids.flatMap((id) => [
    ["eth_call", [{ to: addr, data: call("getChallengeCore", [id]) }, "latest"]],
    ["eth_call", [{ to: addr, data: call("getChallengeText", [id]) }, "latest"]],
  ]);
  const cres = await rpcBatch(ccalls);

  const challenges = [];
  const subRefs = [];
  ids.forEach((id, i) => {
    const [creator, createdAt, deadline, status, reward, accepted, subCount] = decodeArgs(
      ["address", "uint64", "uint64", "uint8", "uint256", "uint256", "uint256"], cres[i * 2]);
    const [title, category, details] = decodeArgs(["string", "string", "string"], cres[i * 2 + 1]);
    const d = parseDetails(details);
    const key = `chain:${id}`;
    challenges.push({
      key, source: "chain", sample: false, chainId: id, title, category,
      description: d.description || "", objective: d.objective || "", inputData: d.inputData || "",
      constraints: d.constraints || "", expectedOutput: d.expectedOutput || "",
      deadline: deadline > 0n ? new Date(Number(deadline) * 1000).toISOString().slice(0, 10) : "",
      deadlineTs: Number(deadline),
      rewardAsset: "QMS", rewardAmount: "", rewardWei: reward.toString(),
      creator, createdAt: Number(createdAt) * 1000, status: CHALLENGE_STATUS[Number(status)] || STATUS.OPEN, txHash: "",
    });
    for (let s = 0; s < Number(subCount); s++) subRefs.push([id, s]);
  });

  const submissions = [];
  if (subRefs.length) {
    const scalls = subRefs.flatMap(([cid, sid]) => [
      ["eth_call", [{ to: addr, data: call("getSubmissionCore", [cid, sid]) }, "latest"]],
      ["eth_call", [{ to: addr, data: call("getSubmissionContent", [cid, sid]) }, "latest"]],
    ]);
    const sres = await rpcBatch(scalls);
    subRefs.forEach(([cid, sid], i) => {
      const [solver, submittedAt, status] = decodeArgs(["address", "uint64", "uint8"], sres[i * 2]);
      const [content] = decodeArgs(["string"], sres[i * 2 + 1]);
      submissions.push({
        key: `chain:${cid}:${sid}`, source: "chain", challengeKey: `chain:${cid}`, chainId: cid, subId: sid,
        solver, content, submittedAt: Number(submittedAt) * 1000, status: SUB_STATUSES[Number(status)] || SUB_STATUS.PENDING, txHash: "",
      });
    });
  }
  return { challenges, submissions };
}

/* ---------- writes (each returns { hash, receipt }) ---------- */
async function send(addr, name, values, value = 0n, onSent) {
  const hash = await sendTransaction({ to: addr, data: call(name, values), value });
  onSent?.(hash);
  const receipt = await waitForReceipt(hash);
  return { hash, receipt };
}

export function publishChallenge(addr, c, rewardWei, onSent) {
  const deadline = c.deadline ? Math.floor(new Date(`${c.deadline}T23:59:59`).getTime() / 1000) : 0;
  return send(addr, "createChallenge", [c.title, c.category, JSON.stringify(detailsPayload(c)), deadline], rewardWei, onSent);
}
export const publishSubmission = (addr, chainId, s, onSent) => send(addr, "submitSolution", [chainId, submissionContent(s)], 0n, onSent);
export const chainReview = (addr, action, chainId, subId, onSent) =>
  send(addr, { shortlist: "shortlistSubmission", reject: "rejectSubmission", accept: "acceptSubmission" }[action], [chainId, subId], 0n, onSent);
export const chainCancel = (addr, chainId, onSent) => send(addr, "cancelChallenge", [chainId], 0n, onSent);
