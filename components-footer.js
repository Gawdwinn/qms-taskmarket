import { LINKS } from "./links.js";

const ICON = {
  x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.2-8.3L1.8 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.3 4.7H5.5z"/></svg>',
  telegram: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M21.4 3.6 2.7 10.8c-1.3.5-1.2 1.2-.2 1.5l4.8 1.5 1.8 5.6c.2.6.1.8.7.8.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.3-1.4zM8.4 13.2l9.3-5.9c.4-.3.8-.1.5.2l-7.6 6.9-.3 3.1z"/></svg>',
  discord: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M20.3 5.4A17 17 0 0 0 16 4l-.5 1a15.7 15.7 0 0 0-7 0L8 4a17 17 0 0 0-4.3 1.4C1 9.500.3 13.500.6 17.400a17 17 0 0 0 5.200 2.600l1.100-1.800a11 11 0 0 1-1.700-.8l.4-.3a12 12 0 0 0 10.800 0l.4.3c-.5.300-1.100.600-1.700.8l1.100 1.800a17 17 0 0 0 5.200-2.600c.4-4.500-.7-8.500-3.100-12zM8.700 15.100c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2zm6.600 0c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2z"/></svg>',
  github: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.500 11.500 0 0 0-3.600 22.400c.6.100.8-.2.8-.6v-2c-3.200.7-3.900-1.500-3.900-1.500-.5-1.300-1.300-1.700-1.300-1.700-1-.7.100-.7.100-.7 1.200.1 1.800 1.200 1.800 1.200 1 1.800 2.700 1.300 3.400 1 .1-.8.400-1.300.7-1.600-2.600-.3-5.300-1.300-5.300-5.700 0-1.300.5-2.300 1.200-3.100-.1-.3-.5-1.500.1-3.100 0 0 1-.3 3.200 1.200a11 11 0 0 1 5.800 0c2.200-1.500 3.200-1.200 3.200-1.200.6 1.600.2 2.800.1 3.100.8.800 1.200 1.800 1.200 3.100 0 4.400-2.700 5.400-5.300 5.700.4.400.8 1.100.8 2.200v3.200c0 .3.2.7.8.6A11.500 11.500 0 0 0 12 .5z"/></svg>',
};
const a = (href, label, extra = "") => `<a href="${href}" target="_blank" rel="noopener noreferrer"${extra}>${label}</a>`;
const social = (href, icon, label) => (href ? `<a class="soc" href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${label}" title="${label}">${ICON[icon]}</a>` : "");

export function renderFooter(el) {
  if (!el) return;
  const L = LINKS;
  const mine = social(L.projectX, "x", "QMS TaskMarket on X") + social(L.projectDiscord, "discord", "QMS TaskMarket on Discord") + social(L.github, "github", "QMS TaskMarket on GitHub");
  const qms = social(L.qmsX, "x", "QMS Network on X") + social(L.qmsTelegram, "telegram", "QMS Network on Telegram") + social(L.qmsDiscord, "discord", "QMS Network on Discord");
  el.innerHTML = `<div class="wrap">
    <div class="foot-grid">
      <div class="foot-brand">
        <strong>QMS TaskMarket</strong>
        <p>Publish a problem, compare the solutions, and pay the best one through escrow on QMS Testnet.</p>
        <div class="socials">${mine}</div>
      </div>
      <nav aria-label="Product"><h4>Product</h4><a href="#/marketplace">Marketplace</a><a href="#/dashboard">Dashboard</a><a href="#/network">Network status</a></nav>
      <nav aria-label="Resources"><h4>Resources</h4>${a(L.docs, "QMS docs")}${a(L.faucet, "Testnet faucet")}${a(L.explorer, "Block explorer")}${a(L.github, "Source code")}</nav>
      <nav aria-label="Community"><h4>QMS community</h4>${a(L.site, "qms.finance")}<div class="socials">${qms}</div></nav>
    </div>
    <p class="foot-note">An independent community prototype, not an official QMS product. Testnet only · Not audited · Local challenges never touch the blockchain.</p>
  </div>`;
}
