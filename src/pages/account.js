// Profile: name, email, appearance.
import { api, fmtDate, invalidateAccountCache, loadAccountCached } from "../lib/api.js";
import { renderPastDueBanner } from "../lib/shell.js";
import { bindThemeSwitches, themeSwitchHTML } from "../lib/theme.js";
import { PU_API } from "../lib/features.js";
import { busy, fieldError, toast } from "../lib/ui.js";

export async function initAccount() {
  const mount = document.querySelector("[data-theme-labelled]");
  mount.innerHTML = themeSwitchHTML({ labels: true });
  bindThemeSwitches(mount);

  const account = await loadAccountCached();
  if (!account) return;
  renderPastDueBanner(account, document.querySelector("[data-pastdue]"));
  document.getElementById("pf-first").value = account.firstName || "";
  document.getElementById("pf-last").value = account.lastName || "";
  document.querySelectorAll("[data-my-email]").forEach((n) => (n.textContent = account.email));
  if (account.createdAt) document.querySelector("[data-member-since]").textContent = `Member since ${fmtDate(account.createdAt)}`;

  if (!PU_API) {
    document.querySelectorAll("#pf-first, #pf-last").forEach((i) => (i.readOnly = true));
    const form = document.getElementById("profile-form");
    form.querySelector(".card-foot").remove();
    form.querySelector("[data-member-since]").insertAdjacentHTML("beforebegin", '<p class="small muted" style="margin-top:12px">To change your name, email <a href="mailto:support@auraengine.com">support@auraengine.com</a>.</p>');
  } else document.getElementById("profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const first = document.getElementById("pf-first");
    const last = document.getElementById("pf-last");
    fieldError(first, ""); fieldError(last, "");
    if (!first.value.trim()) return fieldError(first, "Enter your first name.");
    const restore = busy(e.submitter, "Saving…");
    try {
      await api("/api/users/me/profile", { method: "PATCH", body: { firstName: first.value.trim(), lastName: last.value.trim() } });
      invalidateAccountCache();
      toast("Profile saved.");
    } catch (err) {
      toast(err.missingRoute ? "Changing your name isn't available yet. Email support@auraengine.com and we'll change it." : err.message, { error: true });
    } finally {
      restore();
    }
  });

  document.getElementById("email-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("em-new");
    const newEmail = input.value.trim();
    fieldError(input, "");
    if (!/^\S+@\S+\.\S+$/.test(newEmail)) return fieldError(input, "Enter the new address in full, like you@company.com.");
    const restore = busy(e.submitter, "Sending…");
    try {
      await api("/api/auth/emailUpdate", { method: "POST", body: { newEmail } });
      const sent = document.getElementById("email-sent");
      sent.textContent = `Check ${newEmail} for a confirmation link. Your email changes once you open it.`;
      sent.hidden = false;
      input.value = "";
    } catch (err) {
      fieldError(input, err.message);
    } finally {
      restore();
    }
  });
}
