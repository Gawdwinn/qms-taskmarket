/** Modal templates. They only render; behaviour lives in actions.js. */
import { html, raw } from "./utils-dom.js";
import { CATEGORIES, REWARD_ASSETS, LIMITS, QMS_TESTNET } from "./config.js";
import { selectField } from "./components-select.js";
import { fmtDate, fmtDay, shortAddr } from "./utils-format.js";
import { STATUS, SUB_STATUS, getChallenge, getSubmissions, rewardLabel, isMyChallenge, isEscrowed } from "./state-store.js";
import { statusBadge, sourceBadge, subBadge, whoLabel, canSubmit, deadlineLabel } from "./components-cards.js";
import { addressUrl, txUrl } from "./services-chain.js";

const head = (title, sub = "") => html`<div class="modal-head">
  <div><h2>${title}</h2>${sub ? html`<p class="sub">${sub}</p>` : ""}</div>
  <button type="button" class="close-btn" data-action="close-modal" aria-label="Close">✕</button>
</div>`;

const field = (id, label, control, { hint = "", name = id } = {}) =>
  html`<div class="field" data-field="${name}"><label for="${id}">${label}${hint ? html`<span class="hint">${hint}</span>` : ""}</label>${control}<div class="field-error" role="alert" hidden></div></div>`;

/* ───────── publish / edit ───────── */
export function challengeFormModal({ challenge = null, chainReady = false, chainReason = "" } = {}) {
  const c = challenge || {};
  const editing = !!challenge;
  const today = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return html`${head(editing ? "Edit challenge" : "Publish a challenge", editing ? "Updates this challenge. Its solutions are kept." : "Describe the problem. Add detail only if it helps solvers.")}
  <form id="challengeForm" novalidate data-edit="${c.key || ""}">
    ${field("f-title", "Challenge title", html`<input id="f-title" name="title" type="text" maxlength="${LIMITS.titleMax}" placeholder="e.g. Optimize delivery routes" value="${c.title || ""}" autofocus />`, { name: "title" })}
    ${field("f-category", "Category", selectField({ name: "category", options: CATEGORIES, value: c.category || "", placeholder: "Choose a category" }), { name: "category" })}
    ${field("f-desc", "Describe the challenge", html`<textarea id="f-desc" name="description" placeholder="Explain the problem you want solved…">${c.description || ""}</textarea>`, { name: "description" })}
    <details class="more" ${c.objective || c.inputData || c.constraints || c.expectedOutput ? "open" : ""}>
      <summary>Add more detail (optional)</summary>
      <div>
        ${field("f-obj", "Optimization objective", html`<textarea id="f-obj" name="objective" placeholder="What should be minimised or maximised?">${c.objective || ""}</textarea>`, { name: "objective" })}
        ${field("f-in", "Input data", html`<textarea id="f-in" name="inputData" placeholder="Describe or link the data solvers will work with">${c.inputData || ""}</textarea>`, { name: "inputData" })}
        ${field("f-con", "Constraints", html`<textarea id="f-con" name="constraints" placeholder="Capacities, time windows, budgets…">${c.constraints || ""}</textarea>`, { name: "constraints" })}
        ${field("f-out", "Expected output", html`<textarea id="f-out" name="expectedOutput" placeholder="What format should a solution take?">${c.expectedOutput || ""}</textarea>`, { name: "expectedOutput" })}
      </div>
    </details>
    <div class="form-grid">
      ${field("f-deadline", "Deadline", html`<input id="f-deadline" name="deadline" type="date" min="${today}" value="${c.deadline || ""}" />`, { hint: "optional · required for escrow", name: "deadline" })}
      ${field("f-asset", "Reward asset", selectField({ name: "rewardAsset", options: REWARD_ASSETS, value: c.rewardAsset || "QMS" }), { name: "rewardAsset" })}
    </div>
    ${field("f-amount", "Reward amount", html`<input id="f-amount" name="rewardAmount" type="text" inputmode="decimal" placeholder="e.g. 50 (leave empty for “to be discussed”)" value="${c.rewardAmount || ""}" />`, { name: "rewardAmount" })}
    ${editing ? "" : html`<label class="switch ${chainReady ? "" : "disabled"}">
      <input type="checkbox" name="onchain" ${chainReady ? "checked" : "disabled"} />
      <span class="track"></span>
      <span><strong>Publish on-chain (QMS Testnet)</strong>
        <small>${chainReady
          ? "Recorded in the marketplace contract through your wallet (a small network fee applies). Turn off to save it in this browser only."
          : chainReason}</small></span>
    </label>
    <label class="switch ${chainReady ? "" : "disabled"}">
      <input type="checkbox" name="escrow" ${chainReady ? "" : "disabled"} />
      <span class="track"></span>
      <span><strong>Lock the reward in escrow</strong>
        <small>On-chain only. Holds the reward (in QMS) in the contract until you accept a solution. Needs a deadline and a reward amount.</small></span>
    </label>`}
    <div class="form-actions">
      <button type="button" class="btn" data-action="close-modal">Cancel</button>
      <button type="submit" class="btn btn-primary" id="challengeSubmit">${editing ? "Save changes" : "Publish challenge"}</button>
    </div>
  </form>`;
}

/* ───────── submit solution ───────── */
export function submissionFormModal(c, { onChain }) {
  return html`${head("Submit a solution", c.title)}
  <form id="submissionForm" novalidate data-key="${c.key}">
    ${field("s-solution", "Your proposed approach", html`<textarea id="s-solution" name="solution" style="min-height:170px" placeholder="Describe the algorithm, formulation (e.g. QUBO) or method you would use, and what result to expect…" autofocus></textarea>`, { name: "solution" })}
    ${field("s-support", "Supporting information", html`<textarea id="s-support" name="supporting" placeholder="Assumptions, complexity, benchmarks, references…"></textarea>`, { hint: "optional", name: "supporting" })}
    ${field("s-link", "Link", html`<input id="s-link" name="link" type="url" placeholder="https://github.com/you/solution" />`, { hint: "optional · repo, notebook or paper", name: "link" })}
    ${onChain
      ? html`<p class="notice">This is an on-chain challenge. Your solution text is sent as a transaction from your wallet (gas is paid in test QMS) and becomes public.</p>`
      : html`<p class="notice">This challenge is stored locally, so your submission stays in this browser only.</p>`}
    <div class="form-actions">
      <button type="button" class="btn" data-action="close-modal">Cancel</button>
      <button type="submit" class="btn btn-primary" id="submissionSubmit">Submit solution</button>
    </div>
  </form>`;
}

/* ───────── details ───────── */
export function detailsModal(key, wallet) {
  const c = getChallenge(key);
  if (!c) return html`${head("Challenge not found")}<p class="notice">It may have been deleted.</p>`;
  const rows = [["Description", c.description], ["Objective", c.objective], ["Input data", c.inputData], ["Constraints", c.constraints], ["Expected output", c.expectedOutput]].filter(([, v]) => v);
  return html`${head(c.title, c.category)}
  <div style="display:flex;gap:8px;flex-wrap:wrap">${sourceBadge(c)}${statusBadge(c.status)}</div>
  <dl class="kv">
    ${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}
    <dt>Reward</dt><dd><span class="reward">${rewardLabel(c)}</span>${isEscrowed(c) ? " · locked in escrow" : c.source === "chain" ? "" : " · not escrowed (local)"}</dd>
    <dt>Deadline</dt><dd>${deadlineLabel(c)}</dd>
    <dt>Created</dt><dd>${fmtDate(c.createdAt)}</dd>
    <dt>Creator</dt><dd>${c.source === "local" ? "You (this browser)" : html`<a href="${addressUrl(c.creator)}" target="_blank" rel="noopener noreferrer">${shortAddr(c.creator)}</a>`}</dd>
  </dl>
  <div class="form-actions">
    <button class="btn" data-action="view-solutions" data-key="${c.key}">View solutions</button>
    ${canSubmit(c, wallet) ? html`<button class="btn btn-primary" data-action="submit-solution" data-key="${c.key}">Submit solution</button>` : ""}
  </div>`;
}

/* ───────── solutions panel (owner review) ───────── */
export function solutionsModal(key, wallet) {
  const c = getChallenge(key);
  if (!c) return html`${head("Challenge not found")}`;
  const subs = getSubmissions(key);
  const mine = isMyChallenge(c, wallet);
  const active = c.status === STATUS.OPEN || c.status === STATUS.IN_PROGRESS;
  return html`${head(c.title, `Submitted solutions · ${subs.length}`)}
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">${sourceBadge(c)}${statusBadge(c.status)}<span class="reward">${rewardLabel(c)}</span></div>
  ${!subs.length ? html`<p class="notice">No solutions yet. ${canSubmit(c, wallet) ? "Be the first to submit an approach." : ""}</p>` : ""}
  ${subs.map((s) => html`<div class="sol ${s.status === SUB_STATUS.ACCEPTED ? "is-accepted" : ""}">
    <div class="sol-top"><small>${whoLabel(s, wallet)} · ${fmtDate(s.submittedAt)}</small>${subBadge(s.status)}</div>
    <pre>${s.content}</pre>
    ${mine && active && (s.status === SUB_STATUS.PENDING || s.status === SUB_STATUS.SHORTLISTED) ? html`<div class="actions">
      ${s.status === SUB_STATUS.PENDING ? html`<button class="btn btn-sm" data-action="review" data-op="shortlist" data-sub="${s.key}">Shortlist</button>` : ""}
      <button class="btn btn-sm btn-ok" data-action="review" data-op="accept" data-sub="${s.key}">${isEscrowed(c) ? "Accept & pay reward" : "Accept"}</button>
      <button class="btn btn-sm btn-danger" data-action="review" data-op="reject" data-sub="${s.key}">Reject</button>
    </div>` : ""}
  </div>`)}
  ${c.source === "chain" && !mine && subs.length ? html`<p class="notice">Only the challenge creator can review submissions.</p>` : ""}`;
}

/* ───────── confirm ───────── */
export function confirmModal({ title, body, confirmLabel = "Confirm", danger = false }) {
  return html`${head(title)}
  <div style="color:var(--muted);line-height:1.7;font-size:14.5px">${body}</div>
  <div class="form-actions" style="margin-top:22px">
    <button class="btn" data-action="confirm-no" autofocus>Cancel</button>
    <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-action="confirm-yes">${confirmLabel}</button>
  </div>`;
}

/* ───────── wallet ───────── */
export function walletPickerModal(wallets) {
  return html`${head("Connect a wallet", "Choose the wallet you use for QMS Testnet.")}
  ${wallets.map((w) => html`<button class="wallet-opt" data-action="pick-wallet" data-id="${w.id}">${w.icon && /^data:image\//.test(w.icon) ? html`<img src="${w.icon}" alt="" />` : ""}${w.name}</button>`)}`;
}

export function noWalletModal() {
  return html`${head("No wallet detected", "QMS is an EVM chain, so any wallet that supports custom networks works.")}
  <p class="notice">Install <b>MetaMask</b> or <b>Rabby</b>, then reload. <b>On a phone</b>, wallets only inject into their own in-app browser: open this site from inside your wallet app's browser.</p>
  <p style="color:var(--muted);font-size:14px;line-height:1.7">You can still browse everything without a wallet. A wallet is only needed to publish, submit, or settle on-chain.</p>
  <div class="form-actions">
    <a class="btn" href="${QMS_TESTNET.docsUrl}/onboarding/add-qms-network/" target="_blank" rel="noopener noreferrer">How to add QMS Testnet</a>
    <button class="btn btn-primary" data-action="close-modal">OK</button>
  </div>`;
}

export function walletInfoModal({ account, chainId, walletName, balance, onQms }) {
  return html`${head("Wallet", walletName)}
  <dl class="dl">
    <dt>Address</dt><dd><a href="${addressUrl(account)}" target="_blank" rel="noopener noreferrer">${account}</a></dd>
    <dt>Network</dt><dd>${onQms ? "QMS Testnet (19480)" : `Chain ${chainId} — not QMS Testnet`}</dd>
    <dt>Balance</dt><dd>${balance === null ? "—" : `${balance} QMS`}</dd>
  </dl>
  <div class="form-actions" style="margin-top:22px">
    <a class="btn" href="${QMS_TESTNET.faucetUrl}" target="_blank" rel="noopener noreferrer">Get test QMS</a>
    ${onQms ? "" : html`<button class="btn btn-primary" data-action="switch-network">Switch to QMS Testnet</button>`}
    <button class="btn btn-danger" data-action="disconnect">Disconnect</button>
  </div>
  <p class="notice" style="margin-top:16px">“Disconnect” only forgets the wallet inside this app. To fully revoke access, use your wallet's connected-sites settings.</p>`;
}

export { txUrl, fmtDay };
