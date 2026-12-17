/**
 * Safe HTML templating. Every interpolated value is escaped unless it was
 * produced by html`` / raw(). This is the app's only path to innerHTML, so
 * user-supplied text (titles, solutions…) can never inject markup.
 */
class Raw {
  constructor(s) {
    this.s = s;
  }
  toString() {
    return this.s;
  }
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
export const esc = (v) => String(v).replace(/[&<>"'`]/g, (c) => ESC[c]);

const part = (v) => {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join("");
  if (v === null || v === undefined || v === false) return "";
  return esc(v);
};

export const raw = (s) => new Raw(s);
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => (out += part(v) + strings[i + 1]));
  return new Raw(out);
}
export const mount = (el, tpl) => {
  el.innerHTML = part(tpl);
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ---------- toasts ---------- */
export function toast(message, kind = "info", ms = 4200) {
  const host = $("#toasts");
  if (!host) return;
  const el = document.createElement("div");
  el.className = `toast toast-${kind}`;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 250);
  }, ms);
}

/* ---------- modal ---------- */
let lastFocus = null;
let onCloseCb = null;

export function openModal(tpl, { size = "md", onClose = null } = {}) {
  const root = $("#modalRoot");
  lastFocus = document.activeElement;
  onCloseCb = onClose;
  mount(
    root,
    html`<div class="modal-backdrop" data-action="modal-backdrop">
      <div class="modal modal-${size}" role="dialog" aria-modal="true" tabindex="-1">${tpl}</div>
    </div>`
  );
  root.hidden = false;
  document.body.classList.add("modal-open");
  const dlg = $(".modal", root);
  (dlg.querySelector("[autofocus], input, textarea, button.select-btn") || dlg).focus({ preventScroll: true });
  return dlg;
}

export function closeModal() {
  const root = $("#modalRoot");
  if (root.hidden) return;
  root.hidden = true;
  root.innerHTML = "";
  document.body.classList.remove("modal-open");
  const cb = onCloseCb;
  onCloseCb = null;
  cb?.();
  lastFocus?.focus?.({ preventScroll: true });
}

export const isModalOpen = () => !$("#modalRoot").hidden;
