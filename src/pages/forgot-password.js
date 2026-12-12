// Forgot password: one field. The success message is the same whether or not
// an account exists, so the page can't be used to find out who has one.
import { api } from "../lib/api.js";
import { busy, fieldError } from "../lib/ui.js";

export function emailWasInvalid(email) {
  return !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim().toLowerCase());
}

export function initForgotPassword() {
  const form = document.getElementById("forgot-form");
  if (!form) return;
  const input = document.getElementById("email");
  const errEl = document.getElementById("forgot-error");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errEl.hidden = true;
    const email = input.value.trim().toLowerCase();
    if (emailWasInvalid(email)) return fieldError(input, "Enter an email like you@company.com.");
    fieldError(input, "");
    const restore = busy(document.getElementById("forgot-submit"), "Sending…");
    try {
      await api("/api/auth/forgot", { method: "POST", body: { email } });
      form.hidden = true;
      document.getElementById("forgot-email").textContent = email;
      document.getElementById("forgot-success").hidden = false;
    } catch (err) {
      restore();
      errEl.textContent = err.status === 429
        ? "Too many requests. Please wait a few minutes and try again."
        : "We couldn't send the email just now. Please try again, or write to support@auraengine.com.";
      errEl.hidden = false;
    }
  });
}
