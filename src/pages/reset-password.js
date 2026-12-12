// Reset password from the emailed link (?token=).
import { api } from "../lib/api.js";
import { busy, fieldError } from "../lib/ui.js";

export function initResetPassword() {
  const form = document.getElementById("reset-form");
  if (!form) return;
  const token = (new URLSearchParams(location.search).get("token") || "").trim();
  const status = document.getElementById("token-status");
  const p1 = document.getElementById("new-password");
  const p2 = document.getElementById("confirm-password");
  const errEl = document.getElementById("reset-error");

  if (!token) {
    status.innerHTML = 'This link is incomplete. Open the reset link from your email again, or <a href="forgot-password.html">request a new one</a>.';
    form.hidden = true;
    return;
  }
  status.textContent = "Pick something you don't use anywhere else.";

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errEl.hidden = true;
    fieldError(p1, ""); fieldError(p2, "");
    if (!p1.value) return fieldError(p1, "Enter a new password.");
    if (p1.value !== p2.value) return fieldError(p2, "The two passwords don't match.");
    const restore = busy(document.getElementById("reset-submit"), "Saving…");
    try {
      await api("/api/auth/reset", { method: "POST", body: { token, newPassword: p1.value } });
      form.hidden = true;
      status.innerHTML = 'Your password is changed. <a href="index.html">Sign in with it now</a>.';
    } catch (err) {
      restore();
      errEl.innerHTML = `${err?.message ? err.message.replace(/</g, "&lt;") + " " : ""}The link may have expired or been used already. <a href="forgot-password.html">Request a new one</a>.`;
      errEl.hidden = false;
    }
  });
}
