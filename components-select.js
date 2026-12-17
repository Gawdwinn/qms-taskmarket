/**
 * Accessible custom dropdown (replaces the browser-default <select>).
 * Renders a hidden <input name=…> so it works inside normal forms, and fires a
 * bubbling "change" event on that input when the value changes.
 */
import { html } from "./utils-dom.js";

let seq = 0;

export function selectField({ name, options, value = "", placeholder = "Choose…", label = "", ariaLabel = "" }) {
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const current = opts.find((o) => o.value === value);
  const id = `sel${++seq}`;
  return html`<div class="select" data-select>
    <input type="hidden" name="${name}" value="${value}" />
    <button type="button" class="select-btn" id="${id}" aria-haspopup="listbox" aria-expanded="false" aria-label="${ariaLabel || label || placeholder}">
      <span class="val">${label ? html`<span class="lbl">${label}</span>` : ""}${current ? current.label : html`<span class="ph">${placeholder}</span>`}</span>
    </button>
    <ul class="select-menu" role="listbox" aria-labelledby="${id}" hidden>
      ${opts.map((o) => html`<li role="option" tabindex="-1" data-value="${o.value}" aria-selected="${o.value === value}">${o.label}</li>`)}
    </ul>
  </div>`;
}

function close(sel) {
  sel.classList.remove("open", "up");
  sel.querySelector(".select-menu").hidden = true;
  sel.querySelector(".select-btn").setAttribute("aria-expanded", "false");
}

function open(sel) {
  document.querySelectorAll(".select.open").forEach((s) => s !== sel && close(s));
  const menu = sel.querySelector(".select-menu");
  menu.hidden = false;
  sel.classList.add("open");
  sel.querySelector(".select-btn").setAttribute("aria-expanded", "true");
  const r = sel.getBoundingClientRect();
  if (window.innerHeight - r.bottom < 300 && r.top > 300) sel.classList.add("up");
  const cur = menu.querySelector('[aria-selected="true"]') || menu.firstElementChild;
  setActive(menu, cur);
}

function setActive(menu, li) {
  menu.querySelectorAll(".active").forEach((x) => x.classList.remove("active"));
  if (li) { li.classList.add("active"); li.scrollIntoView({ block: "nearest" }); }
}

function choose(sel, li) {
  const input = sel.querySelector('input[type="hidden"]');
  const label = sel.dataset.labelPrefix;
  input.value = li.dataset.value;
  sel.querySelectorAll("li").forEach((x) => x.setAttribute("aria-selected", String(x === li)));
  const val = sel.querySelector(".val");
  const lbl = val.querySelector(".lbl");
  val.textContent = "";
  if (lbl) val.appendChild(lbl);
  val.append(li.textContent);
  close(sel);
  sel.querySelector(".select-btn").focus();
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Call once. Uses document-level delegation, so dynamically rendered selects just work. */
export function initSelects() {
  document.addEventListener("click", (e) => {
    const sel = e.target.closest?.("[data-select]");
    if (!sel) return document.querySelectorAll(".select.open").forEach(close);
    const li = e.target.closest("li[data-value]");
    if (li) return choose(sel, li);
    if (e.target.closest(".select-btn")) sel.classList.contains("open") ? close(sel) : open(sel);
  });

  document.addEventListener("keydown", (e) => {
    const sel = e.target.closest?.("[data-select]");
    if (!sel) return;
    const menu = sel.querySelector(".select-menu");
    const isOpen = sel.classList.contains("open");
    const items = [...menu.querySelectorAll("li")];
    const idx = items.findIndex((x) => x.classList.contains("active"));
    if (e.key === "Escape" && isOpen) { e.preventDefault(); e.stopPropagation(); close(sel); sel.querySelector(".select-btn").focus(); return; }
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      if (!isOpen) return open(sel);
      setActive(menu, items[Math.max(0, Math.min(items.length - 1, idx + (e.key === "ArrowDown" ? 1 : -1)))]);
    } else if ((e.key === "Enter" || e.key === " ") && isOpen && idx >= 0) {
      e.preventDefault(); choose(sel, items[idx]);
    } else if (e.key === "Tab" && isOpen) close(sel);
  }, true);
}
