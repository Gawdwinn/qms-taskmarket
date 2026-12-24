import { ctx } from "./state-app.js";
import { QMS_TESTNET } from "./config.js";
import { $, $$, mount, html, isModalOpen, closeModal } from "./utils-dom.js";
import { shortAddr } from "./utils-format.js";
import * as store from "./state-store.js";
import * as chain from "./services-chain.js";
import { getContractAddress } from "./services-contract.js";
import { initSelects } from "./components-select.js";
import { startLandscape } from "./components-landscape.js";
import { renderHome } from "./pages-home.js";
import { renderMarketplace, renderResults, modeBanner } from "./pages-marketplace.js";
import { renderDashboard } from "./pages-dashboard.js";
import { renderNetwork } from "./pages-network.js";
import * as actions from "./actions.js";
import { renderFooter } from "./components-footer.js";

/* ───────────── theme (light default, remembered per browser) ───────────── */
const THEME_KEY = "qmsTaskMarket.theme";
function applyTheme(t, save) {
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "dark" ? "#07060d" : "#f6f4fb");
  for (const btn of $$(".js-theme")) btn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
  if (save) { try { localStorage.setItem(THEME_KEY, t); } catch {} }
}
let savedTheme = "light";
try { savedTheme = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; } catch {}
applyTheme(savedTheme, false);
document.addEventListener("click", (e) => {
  if (!e.target.closest?.(".js-theme")) return;
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
});

/* ───────────── decorative 3D logo background (layers stacked in depth) ───────────── */
(function buildLogo3d() {
  const host = document.getElementById("logo3d");
  if (!host) return;
  const NS = "http://www.w3.org/2000/svg", LAYERS = 14;
  for (let i = 0; i < LAYERS; i++) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "logo3d-layer");
    svg.style.setProperty("--i", String(i - (LAYERS - 1) / 2));
    const use = document.createElementNS(NS, "use");
    use.setAttribute("href", "#qmsMark");
    svg.appendChild(use);
    host.appendChild(svg);
  }
})();

renderFooter($("#footer"));
// cards open on Enter, like a click
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches?.(".task-card")) e.target.click(); });

const app = $("#app");
let stopOrb = null;
let currentRoute = "";

/* ───────────── routing ───────────── */
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, "");
  const [name, sub] = h.split("/");
  if (name === "marketplace") return { name };
  if (name === "dashboard") return { name, sub: sub === "solver" ? "solver" : "client" };
  if (name === "network") return { name };
  return { name: "home" };
}

function render() {
  const r = parseRoute();
  const changed = r.name !== currentRoute;
  currentRoute = r.name;
  if (r.name === "dashboard") ctx.dashTab = r.sub;
  stopOrb?.(); stopOrb = null;

  const page = { home: () => renderHome(ctx), marketplace: () => renderMarketplace(ctx, ctx.filters), dashboard: () => renderDashboard(ctx, ctx.dashTab), network: () => renderNetwork(ctx) }[r.name]();
  mount(app, page);

  $$("[data-route]").forEach((a) => (a.getAttribute("data-route") === r.name ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#mobileMenu").classList.remove("open");
  $("[data-action=nav-toggle]").setAttribute("aria-expanded", "false");
  if (r.name === "home") stopOrb = startLandscape($("#landscape"));
  if (changed) window.scrollTo({ top: 0 });
  applyNet();
}

/** Re-render in place without destroying inputs the user is typing in. */
let booted = false;
function refreshView(full = false) {
  if (!booted) return; // store/chain events can fire before the first render
  if (full) return render();
  const r = parseRoute().name;
  if (r === "marketplace") {
    const banner = $("#modeBanner"), results = $("#results");
    if (!banner || !results) return render();
    mount(banner, modeBanner(ctx));
    mount(results, renderResults(ctx, ctx.filters));
  } else if (r === "network") {
    if (!document.activeElement?.matches?.("#contractInput")) render();
  } else render();
}
actions.setRefreshView(refreshView);

/* ───────────── nav (wallet + network pill) ───────────── */
function renderNav() {
  const w = ctx.walletState;
  const btn = $("#walletBtn");
  btn.textContent = w.connected ? shortAddr(w.account) : "Connect wallet";
  btn.classList.toggle("btn-primary", !w.connected);
  btn.setAttribute("aria-label", w.connected ? `Wallet ${w.account}` : "Connect wallet");
  const pill = $("#netPill");
  if (w.connected && !w.onQms) {
    pill.className = "pill warn hide-sm";
    pill.dataset.action = "switch-network";
    mount(pill, html`<i class="dot wait"></i>Wrong network · switch`);
    return;
  }
  delete pill.dataset.action;
  const { state } = ctx.net;
  pill.className = `pill hide-sm ${state === "ok" ? "ok" : state === "error" ? "bad" : ""}`;
  mount(pill, html`<i class="dot ${state === "ok" ? "" : state === "error" ? "off" : "wait"}"></i>${QMS_TESTNET.name} <small>${state === "ok" ? "LIVE" : state === "error" ? "OFFLINE" : "…"}</small>`);
}

/* ───────────── live network status ───────────── */
function applyNet() {
  const n = ctx.net;
  const set = (name, text) => $$(`[data-bind="${name}"]`).forEach((el) => (el.textContent = text));
  set("block", n.state === "ok" ? `#${n.block.toLocaleString("en-US")}` : "—");
  set("latency", n.state === "ok" ? `${n.latencyMs} ms` : "—");
  set("statusText", n.state === "ok" ? (n.chainOk ? "Online · chain ID verified" : "Online · UNEXPECTED chain ID") : n.state === "error" ? "RPC unreachable" : "Checking…");
  set("chainText", n.state === "ok" ? `${n.chainId} ${n.chainOk ? "✓" : "✗ (expected 19480)"}` : `${QMS_TESTNET.chainId} (expected)`);
  $$('[data-bind="dot"], [data-bind="dot2"]').forEach((el) => {
    el.classList.toggle("wait", n.state === "loading");
    el.classList.toggle("off", n.state === "error" || (n.state === "ok" && !n.chainOk));
  });
}

async function pollNetwork() {
  try {
    const s = await chain.getNetworkStatus();
    ctx.net = { state: "ok", block: s.block, latencyMs: s.latencyMs, chainOk: s.chainOk, chainId: s.chainId };
  } catch {
    ctx.net = { ...ctx.net, state: "error" };
  }
  renderNav();
  applyNet();
}

/* ───────────── events ───────────── */
document.addEventListener("click", actions.onClick);
document.addEventListener("submit", actions.onSubmit);
document.addEventListener("input", (e) => {
  actions.clearFieldError(e.target);
  if (e.target.id === "searchBox") { ctx.filters.search = e.target.value; refreshView(); }
});
document.addEventListener("change", (e) => {
  if (!e.target.closest?.("#toolbar") || !e.target.name) return;
  ctx.filters[e.target.name] = e.target.value;
  refreshView();
});
document.addEventListener("click", (e) => {
  const chip = e.target.closest?.("#hasSubs");
  if (!chip) return;
  ctx.filters.hasSubmissions = !ctx.filters.hasSubmissions;
  chip.setAttribute("aria-pressed", String(ctx.filters.hasSubmissions));
  refreshView();
});
document.addEventListener("keydown", (e) => {
  if (!isModalOpen()) return;
  if (e.key === "Escape") return closeModal();
  if (e.key !== "Tab") return;
  // keep focus inside the dialog
  const items = $$("button:not(:disabled), a[href], input:not([type=hidden]):not(:disabled), textarea, summary, [tabindex='0']", $(".modal")).filter((el) => el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
window.addEventListener("hashchange", () => { if (isModalOpen()) closeModal(); render(); });

store.subscribe(() => { if (document.readyState !== "loading") refreshView(); });
chain.onWalletChange((s) => {
  ctx.walletState = s;
  ctx.wallet = s.account || "";
  renderNav();
  refreshView(true);
});

/* ───────────── boot ───────────── */
store.loadLocal();
initSelects();
chain.discoverWallets();
booted = true;
render();
renderNav();
pollNetwork();
setInterval(pollNetwork, 15000);
actions.refreshChain();
actions.restoreWallet();
