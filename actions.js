/**
 * User-journey logic: every click/submit handler lives here.
 * Local actions touch only the local store. Anything marked "chain" goes through
 * the wallet as a real transaction and is confirmed against a receipt.
 */
import { ctx, DEFAULT_FILTERS } from "./state-app.js";
import { html, $, $$, toast, openModal, closeModal, mount } from "./utils-dom.js";
import { byteLength, parseUnits, formatUnits } from "./utils-format.js";
import { LIMITS, STORAGE_KEYS } from "./config.js";
import * as store from "./state-store.js";
import * as chain from "./services-chain.js";
import * as contract from "./services-contract.js";
import { normaliseChallengeInput, validateChallenge, normaliseSubmissionInput, validateSubmission, submissionContent } from "./utils-validate.js";
import * as M from "./components-modals.js";
import { txbar } from "./components-txbar.js";

let refreshView = () => {};
export const setRefreshView = (fn) => (refreshView = fn);

/* ───────────────────────── chain data ───────────────────────── */
let loadToken = 0;
export async function refreshChain() {
  const addr = contract.getContractAddress();
  ctx.chain.address = addr;
  const token = ++loadToken;
  if (!addr) {
    ctx.chain.status = "idle"; ctx.chain.error = "";
    store.clearRemote();
    return refreshView();
  }
  ctx.chain.status = "loading";
  refreshView();
  try {
    const data = await contract.loadFromChain(addr);
    if (token !== loadToken) return;
    store.setRemote(data);
    ctx.chain.status = "ok"; ctx.chain.error = "";
  } catch (e) {
    if (token !== loadToken) return;
    ctx.chain.status = "error"; ctx.chain.error = e.message || "Unknown error.";
  }
  refreshView();
}

/* ───────────────────────── wallet ───────────────────────── */
let pickResolver = null;

export async function connectFlow() {
  const wallets = chain.listWallets();
  if (!wallets.length) { openModal(M.noWalletModal(), { size: "sm" }); return false; }
  if (wallets.length === 1) return doConnect(wallets[0]);
  return new Promise((resolve) => {
    pickResolver = resolve;
    openModal(M.walletPickerModal(wallets), { size: "sm", onClose: () => { pickResolver?.(false); pickResolver = null; } });
  });
}

async function doConnect(entry) {
  try {
    await chain.connectWallet(entry);
    store.storage.set(STORAGE_KEYS.wallet, entry.id);
    toast(`Connected ${chain.walletState.walletName}.`, "success");
    return true;
  } catch (e) {
    toast(e.message, "error");
    return false;
  }
}

/** Re-attach silently to a previously authorised wallet. Never prompts. */
export async function restoreWallet() {
  const last = store.storage.get(STORAGE_KEYS.wallet);
  if (!last) return;
  await new Promise((r) => setTimeout(r, 150)); // let EIP-6963 announcements arrive
  const entry = chain.listWallets().find((w) => w.id === last);
  if (entry) await chain.connectWallet(entry, { silent: true }).catch(() => {});
}

async function requireWallet() {
  if (!ctx.walletState.connected && !(await connectFlow())) return false;
  try { await chain.ensureQmsNetwork(); return true; } catch (e) { toast(e.message, "error"); return false; }
}

async function openWalletInfo() {
  let balance = null;
  try { balance = formatUnits(await chain.getBalance(ctx.wallet)).slice(0, 12); } catch {}
  openModal(M.walletInfoModal({ ...ctx.walletState, balance }), { size: "sm" });
}

/* ───────────────────────── generic helpers ───────────────────────── */
let confirmResolver = null;
function confirmDialog(opts) {
  return new Promise((resolve) => {
    confirmResolver = resolve;
    openModal(M.confirmModal(opts), { size: "sm", onClose: () => { confirmResolver?.(false); confirmResolver = null; } });
  });
}
function answerConfirm(v) {
  const r = confirmResolver; confirmResolver = null;
  closeModal();
  r?.(v);
}

function showErrors(form, errors) {
  $$(".field[data-invalid]", form).forEach((f) => { f.removeAttribute("data-invalid"); const er = $(".field-error", f); er.hidden = true; er.textContent = ""; });
  let first = null;
  for (const [name, msg] of Object.entries(errors)) {
    const f = $(`[data-field="${name}"]`, form);
    if (!f) continue;
    f.setAttribute("data-invalid", "");
    const er = $(".field-error", f); er.textContent = msg; er.hidden = false;
    first ||= $("input:not([type=hidden]), textarea, .select-btn", f);
  }
  first?.focus();
  return Object.keys(errors).length === 0;
}
export function clearFieldError(target) {
  const f = target.closest?.(".field[data-invalid]");
  if (!f) return;
  f.removeAttribute("data-invalid");
  const er = $(".field-error", f); er.hidden = true;
}

const setBusy = (btn, on) => btn && (btn.classList.toggle("busy", on), (btn.disabled = on));

/** Run one on-chain action with progress UI. Resolves true on a confirmed receipt. */
async function runTx(label, fn) {
  const addr = ctx.chain.address;
  if (!addr) { toast("No marketplace contract is configured.", "error"); return false; }
  if (!(await requireWallet())) return false;
  txbar.pending(label);
  try {
    const { hash } = await fn(addr, (h) => txbar.sent(label, h));
    txbar.done(label, hash);
    await refreshChain();
    return true;
  } catch (e) {
    txbar.fail(e.message);
    toast(e.message, "error");
    return false;
  }
}

const reopenSolutions = (key) => openModal(M.solutionsModal(key, ctx.wallet), { size: "lg" });

/* ───────────────────────── publish / edit ───────────────────────── */
function openPublish(editKey = "") {
  const challenge = editKey ? store.getChallenge(editKey) : null;
  const chainReady = !!ctx.chain.address;
  openModal(M.challengeFormModal({
    challenge, chainReady,
    chainReason: "On-chain publishing needs a deployed TaskMarketplace contract. Add its address on the Network page to enable this.",
  }), { size: "md" });
}

async function submitChallengeForm(form) {
  const fd = new FormData(form);
  const raw = Object.fromEntries(fd);
  const editingNow = !!form.dataset.edit;
  const onchain = !editingNow && fd.get("onchain") === "on";
  raw.escrow = fd.get("escrow") === "on";
  if (!editingNow && raw.escrow && !onchain) return toast("Escrow needs on-chain publishing. Turn on “Publish on-chain”, or turn escrow off.", "error");
  if (raw.escrow) raw.rewardAsset = "QMS";
  const input = normaliseChallengeInput(raw);
  if (!showErrors(form, validateChallenge(input))) return;

  const editKey = form.dataset.edit;
  if (editKey) {
    const { escrow, ...fields } = input;
    store.updateLocalChallenge(editKey, fields);
    closeModal();
    return toast("Challenge updated.", "success");
  }

  if (!onchain) {
    const { escrow, ...fields } = input;
    store.createLocalChallenge(fields);
    closeModal();
    return toast("Challenge published locally. It's stored in this browser only.", "success");
  }

  // on-chain without escrow: nothing is locked, so the reward is just text and cannot be paid by the contract
  if (!input.escrow && input.rewardAmount) {
    showErrors(form, { rewardAmount: "Only an escrowed reward is stored on-chain. Turn on escrow to lock it, or clear this field." });
    return;
  }
  const amount = input.escrow ? parseUnits(input.rewardAmount) : 0n;
  // escrow: ask for an explicit second click before any funds are committed
  if (input.escrow && form.dataset.confirm !== "1") {
    form.dataset.confirm = "1";
    const box = document.createElement("div");
    box.className = "notice warn";
    box.id = "escrowConfirm";
    box.textContent = `You are about to lock ${formatUnits(amount)} QMS in the marketplace contract. It is paid out only when you accept a solution. If nobody is shortlisted you can cancel for a refund; after a shortlist you must wait until the deadline plus 7 days.`;
    $(".form-actions", form).before(box);
    $("#challengeSubmit", form).textContent = "Confirm & sign in wallet";
    box.scrollIntoView({ block: "nearest" });
    return;
  }
  const btn = $("#challengeSubmit", form);
  setBusy(btn, true);
  closeModal();
  const ok = await runTx("Publishing challenge", (addr, onSent) => contract.publishChallenge(addr, input, amount, onSent));
  if (ok) toast(input.escrow ? "Challenge published on QMS Testnet with the reward in escrow." : "Challenge published on QMS Testnet.", "success");
}

/* ───────────────────────── submit solution ───────────────────────── */
function openSubmit(key) {
  const c = store.getChallenge(key);
  if (!c) return toast("Challenge not found.", "error");
  openModal(M.submissionFormModal(c, { onChain: c.source === "chain" }), { size: "md" });
}

async function submitSolutionForm(form) {
  const c = store.getChallenge(form.dataset.key);
  if (!c) return toast("Challenge not found.", "error");
  const input = normaliseSubmissionInput(Object.fromEntries(new FormData(form)));
  const errors = validateSubmission(input);
  const content = submissionContent(input);
  if (!errors.solution && byteLength(content) > LIMITS.contentBytesMax) errors.solution = "Your submission is too long to store. Shorten it or link to your work.";
  if (!showErrors(form, errors)) return;

  if (c.source === "local") {
    try { store.createLocalSubmission(c.key, content); } catch (e) { return toast(e.message, "error"); }
    closeModal();
    return toast("Solution submitted. It is stored in this browser only.", "success");
  }
  closeModal();
  const ok = await runTx("Submitting solution", (addr, onSent) => contract.publishSubmission(addr, c.chainId, input, onSent));
  if (ok) toast("Solution recorded on-chain.", "success");
}

/* ───────────────────────── review / manage ───────────────────────── */
async function review(subKey, op) {
  const sub = store.getAllSubmissions().find((s) => s.key === subKey);
  const c = sub && store.getChallenge(sub.challengeKey);
  if (!sub || !c) return toast("Submission not found.", "error");

  if (op === "accept" || op === "reject") {
    const pays = op === "accept" && store.isEscrowed(c);
    const yes = await confirmDialog({
      title: op === "accept" ? "Accept this solution?" : "Reject this solution?",
      body: op === "accept"
        ? pays ? `This sends ${store.rewardLabel(c)} from escrow to the solver and completes the challenge. It cannot be undone.` : "This marks the challenge Completed. No other solution can be accepted afterwards."
        : "The solver will see it as rejected.",
      confirmLabel: op === "accept" ? (pays ? "Accept & pay" : "Accept") : "Reject",
      danger: op === "reject",
    });
    if (!yes) return reopenSolutions(c.key);
  }

  if (sub.source === "local") {
    try { store.reviewLocalSubmission(sub.key, op); } catch (e) { toast(e.message, "error"); }
    return reopenSolutions(c.key);
  }
  closeModal();
  const labels = { shortlist: "Shortlisting", reject: "Rejecting", accept: "Accepting solution" };
  const ok = await runTx(labels[op], (addr, onSent) => contract.chainReview(addr, op, c.chainId, sub.subId, onSent));
  if (ok && op === "accept") toast("Solution accepted. Reward released by the contract.", "success");
  reopenSolutions(c.key);
}

async function removeLocal(key) {
  const c = store.getChallenge(key);
  const n = store.getSubmissions(key).length;
  const yes = await confirmDialog({
    title: "Delete this challenge?",
    body: `“${c?.title}” and its ${n} submitted ${n === 1 ? "solution" : "solutions"} will be permanently removed from this browser.`,
    confirmLabel: "Delete", danger: true,
  });
  if (!yes) return;
  store.deleteLocalChallenge(key);
  toast("Challenge deleted.", "success");
}

async function cancelOnChain(key) {
  const c = store.getChallenge(key);
  const yes = await confirmDialog({
    title: "Cancel and refund?",
    body: store.isEscrowed(c) ? `The challenge closes and ${store.rewardLabel(c)} is returned to your wallet. This is blocked while a solution is shortlisted until the deadline plus 7 days.` : "The challenge closes. Nothing was escrowed.",
    confirmLabel: "Cancel challenge", danger: true,
  });
  if (!yes) return;
  const ok = await runTx("Cancelling challenge", (addr, onSent) => contract.chainCancel(addr, c.chainId, onSent));
  if (ok) toast("Challenge cancelled.", "success");
}

/* ───────────────────────── network page ───────────────────────── */
async function saveContract(btn) {
  const input = $("#contractInput");
  const msg = $("#contractMsg");
  const addr = input.value.trim();
  msg.hidden = true;
  setBusy(btn, true);
  try {
    await contract.verifyContract(addr);
    contract.setContractAddress(addr);
    toast("Contract verified on QMS Testnet.", "success");
    await refreshChain();
  } catch (e) {
    msg.textContent = e.message; msg.hidden = false;
  } finally {
    setBusy(btn, false);
  }
}

/* ───────────────────────── dispatch ───────────────────────── */
export async function onClick(e) {
  const t = e.target.closest("[data-action]");
  if (!t) return;
  const a = t.dataset.action;
  const key = t.dataset.key;

  switch (a) {
    case "modal-backdrop": if (e.target === t) closeModal(); break;
    case "close-modal": closeModal(); break;
    case "confirm-yes": answerConfirm(true); break;
    case "confirm-no": answerConfirm(false); break;
    case "nav-toggle": {
      const m = $("#mobileMenu"); const open = m.classList.toggle("open");
      t.setAttribute("aria-expanded", String(open)); break;
    }
    case "publish": openPublish(); break;
    case "edit": openPublish(key); break;
    case "delete": removeLocal(key); break;
    case "cancel-chain": cancelOnChain(key); break;
    case "details": openModal(M.detailsModal(key, ctx.wallet), { size: "md" }); break;
    case "view-solutions": reopenSolutions(key); break;
    case "submit-solution": openSubmit(key); break;
    case "review": review(t.dataset.sub, t.dataset.op); break;
    case "connect-wallet": ctx.walletState.connected ? openWalletInfo() : connectFlow(); break;
    case "pick-wallet": {
      const entry = chain.listWallets().find((w) => w.id === t.dataset.id);
      const r = pickResolver; pickResolver = null; closeModal();
      r?.(entry ? await doConnect(entry) : false); break;
    }
    case "switch-network": try { await chain.ensureQmsNetwork(); toast("Switched to QMS Testnet.", "success"); closeModal(); } catch (err) { toast(err.message, "error"); } break;
    case "disconnect": chain.disconnectWallet(); store.storage.set(STORAGE_KEYS.wallet, ""); closeModal(); toast("Wallet disconnected from this app."); break;
    case "dash-tab": location.hash = `#/dashboard/${t.dataset.tab}`; break;
    case "refresh-chain": refreshChain(); break;
    case "reset-filters": Object.assign(ctx.filters, DEFAULT_FILTERS); refreshView(true); break;
    case "save-contract": saveContract(t); break;
    case "clear-contract": contract.setContractAddress(""); toast("Contract disconnected. Back to local mode."); refreshChain(); break;
  }
}

export function onSubmit(e) {
  const form = e.target;
  if (form.id === "challengeForm") { e.preventDefault(); submitChallengeForm(form); }
  else if (form.id === "submissionForm") { e.preventDefault(); submitSolutionForm(form); }
}

export { mount, html };
