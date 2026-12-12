// Feedback the portal uses everywhere: toasts for confirmations, dialogs for
// destructive or money steps, inline messages for field errors. No alert().
import { esc } from "./api.js";

function toastHost() {
  let host = document.querySelector(".toasts");
  if (!host) {
    host = document.createElement("div");
    host.className = "toasts";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    document.body.appendChild(host);
  }
  return host;
}

export function toast(message, { error = false, ms = 3500 } = {}) {
  const el = document.createElement("div");
  el.className = `toast${error ? " er" : ""}`;
  el.textContent = message;
  toastHost().appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/**
 * A modal dialog. Resolves true when confirmed, false when dismissed.
 * `confirmText`: the person must type this exact phrase before the button enables.
 * `onConfirm`: async work run while the button shows busy; a thrown error is shown
 * inside the dialog and keeps it open.
 */
export function dialog({ title, body = "", html = "", okLabel = "OK", cancelLabel = "Cancel", danger = false, confirmText = "", onConfirm = null, wide = false }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.innerHTML = `
      <div class="dialog${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ""}</div>
        <div class="dialog-body">${html}
          ${confirmText ? `<div class="field" style="margin-top:12px"><label for="dlg-confirm">Type <b>${esc(confirmText)}</b> to confirm</label><input class="input" id="dlg-confirm" autocomplete="off"></div>` : ""}
          <div class="field-error" data-dlg-error hidden></div>
        </div>
        <div class="dialog-foot">
          <button class="btn" type="button" data-dlg-cancel>${esc(cancelLabel)}</button>
          <button class="btn ${danger ? "danger" : "primary"}" type="button" data-dlg-ok>${esc(okLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";
    const ok = overlay.querySelector("[data-dlg-ok]");
    const typed = overlay.querySelector("#dlg-confirm");
    const errEl = overlay.querySelector("[data-dlg-error]");
    if (typed) {
      ok.disabled = true;
      typed.addEventListener("input", () => {
        ok.disabled = typed.value.trim().toLowerCase() !== confirmText.toLowerCase();
      });
    }
    const close = (result) => {
      overlay.remove();
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
      resolve(result);
    };
    const onKey = (e) => { if (e.key === "Escape") close(false); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest("[data-dlg-cancel]")) close(false);
    });
    ok.addEventListener("click", async () => {
      if (!onConfirm) return close(true);
      errEl.hidden = true;
      const restore = busy(ok, "Working…");
      try {
        await onConfirm(overlay);
        close(true);
      } catch (err) {
        restore();
        errEl.textContent = err.message || "Something went wrong. Please try again.";
        errEl.hidden = false;
      }
    });
    (typed || overlay.querySelector("input, select") || ok).focus();
  });
}

/** Disable a button and show a working label; returns a function that restores it. */
export function busy(btn, label) {
  if (!btn) return () => {};
  const text = btn.textContent;
  btn.disabled = true;
  if (label) btn.textContent = label;
  return () => {
    btn.disabled = false;
    btn.textContent = text;
  };
}

/** Show or clear an error under a field. */
export function fieldError(input, message) {
  if (!input) return;
  const host = input.closest(".field") || input.parentElement;
  let el = host.querySelector(".field-error");
  if (!el) {
    el = document.createElement("div");
    el.className = "field-error";
    host.appendChild(el);
  }
  el.textContent = message || "";
  el.hidden = !message;
  input.setAttribute("aria-invalid", message ? "true" : "false");
  if (message) input.focus();
}

/** One open "⋯" menu at a time; closes on outside click or Escape. */
export function openMenu(anchor, items) {
  closeMenus();
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.setAttribute("role", "menu");
  items.forEach((it) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.textContent = it.label;
    if (it.danger) b.classList.add("danger-text");
    b.addEventListener("click", () => { closeMenus(); it.run(); });
    menu.appendChild(b);
  });
  anchor.parentElement.appendChild(menu);
  anchor.setAttribute("aria-expanded", "true");
  menu.querySelector("button")?.focus();
  setTimeout(() => {
    document.addEventListener("click", closeMenus, { once: true });
  });
}

export function closeMenus() {
  document.querySelectorAll(".menu").forEach((m) => m.remove());
  document.querySelectorAll("[aria-expanded='true']").forEach((b) => b.setAttribute("aria-expanded", "false"));
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenus(); });
