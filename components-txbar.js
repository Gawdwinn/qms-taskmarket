/** Floating transaction progress bar with explorer links. Real transactions only. */
import { html, mount } from "./utils-dom.js";
import { txUrl } from "./services-chain.js";

let el = null;
let timer = 0;

function bar() {
  if (!el) {
    el = document.createElement("div");
    el.className = "txbar";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  clearTimeout(timer);
  return el;
}
const link = (hash) => html`<a href="${txUrl(hash)}" target="_blank" rel="noopener noreferrer">View on QMSScan ↗</a>`;
const autoHide = (ms) => (timer = setTimeout(txbar.hide, ms));

export const txbar = {
  pending(label) { mount(bar(), html`<i class="dot wait"></i><span>${label}: confirm in your wallet…</span>`); },
  sent(label, hash) { mount(bar(), html`<i class="dot wait"></i><span>${label}: waiting for confirmation…</span>${link(hash)}`); },
  done(label, hash) { mount(bar(), html`<i class="dot"></i><span>${label}: confirmed ✓</span>${link(hash)}`); autoHide(9000); },
  fail(msg) { mount(bar(), html`<i class="dot off"></i><span>${msg}</span>`); autoHide(8000); },
  hide() { clearTimeout(timer); el?.remove(); el = null; },
};
