// Security: password, sessions, delete account.
import { api, apiOptional, esc, fmtDate, isBillingExempt, loadAccountCached } from "../lib/api.js";
import { renderPastDueBanner } from "../lib/shell.js";
import { PU_API } from "../lib/features.js";
import { busy, dialog, fieldError, toast } from "../lib/ui.js";

async function changePassword(current, next) {
  if (PU_API) {
    await api("/api/auth/password/change", { method: "POST", body: { currentPassword: current, newPassword: next } });
    return;
  }
  // The reset-token pair the portal has always used.
  const { token } = await api("/api/auth/resetToken", { method: "POST", body: { previousPassword: current, newPassword: next } });
  await api("/api/auth/reset", { method: "POST", body: { token, newPassword: next } });
}

function sessionWhen(s) {
  if (s.current) return "This browser · active now";
  return `Last active ${fmtDate(s.lastSeenAt)} · signed in ${fmtDate(s.createdAt)}`;
}

async function loadSessions() {
  const host = document.getElementById("sessions");
  const btn = document.getElementById("revoke-others");
  let data = null;
  try {
    data = await apiOptional("/api/auth/sessions");
  } catch (err) {
    host.innerHTML = `<div class="card-row muted">Couldn't load sessions: ${esc(err.message)}</div>`;
    return;
  }
  if (!data) {
    // Server without a sessions list yet: keep the one action that exists.
    document.getElementById("sessions-sub").textContent = "Sign out of AURA everywhere, including the engine on other computers.";
    btn.textContent = "Sign out everywhere";
    btn.onclick = async () => {
      const ok = await dialog({
        title: "Sign out everywhere?",
        body: "You'll be signed out on every browser and computer, including this one.",
        okLabel: "Sign out everywhere",
        onConfirm: () => api("/api/auth/logout-all", { method: "POST" }),
      });
      if (ok) location.href = "index.html";
    };
    return;
  }
  const sessions = data.sessions || [];
  const others = sessions.filter((s) => !s.current);
  btn.disabled = others.length === 0;
  host.innerHTML = sessions.map((s) => `
    <div class="card-row">
      <div class="grow"><div>${esc(s.device || "Unknown device")}${s.current ? ' <span class="badge ac">This browser</span>' : ""}</div><div class="small muted">${sessionWhen(s)}</div></div>
      ${s.current ? "" : `<button class="btn ghost sm" type="button" data-revoke="${esc(s.id)}">Sign out</button>`}
    </div>`).join("");
  host.querySelectorAll("[data-revoke]").forEach((b) =>
    b.addEventListener("click", async () => {
      const restore = busy(b, "…");
      try {
        await api(`/api/auth/sessions/${encodeURIComponent(b.dataset.revoke)}`, { method: "DELETE" });
        toast("Session signed out.");
        loadSessions();
      } catch (err) {
        restore();
        toast(err.message, { error: true });
      }
    })
  );
  btn.onclick = async () => {
    const restore = busy(btn, "Signing out…");
    try {
      const { revoked } = await api("/api/auth/sessions/revoke-others", { method: "POST" });
      toast(`Signed out of ${revoked} other ${revoked === 1 ? "session" : "sessions"}.`);
      loadSessions();
    } catch (err) {
      restore();
      toast(err.message, { error: true });
    }
  };
}

export async function initSecurity() {
  const account = await loadAccountCached();
  if (account) renderPastDueBanner(account, document.querySelector("[data-pastdue]"));

  document.getElementById("password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cur = document.getElementById("pw-current");
    const nw = document.getElementById("pw-new");
    const conf = document.getElementById("pw-confirm");
    [cur, nw, conf].forEach((i) => fieldError(i, ""));
    if (!cur.value) return fieldError(cur, "Enter your current password.");
    if (!nw.value) return fieldError(nw, "Enter a new password.");
    if (nw.value !== conf.value) return fieldError(conf, "The two new passwords don't match.");
    const restore = busy(e.submitter, "Updating…");
    try {
      await changePassword(cur.value, nw.value);
      [cur, nw, conf].forEach((i) => (i.value = ""));
      toast(PU_API ? "Password updated. Other sessions were signed out." : "Password updated.");
      if (PU_API) loadSessions();
    } catch (err) {
      // resetToken answers a wrong current password with 401; reset answers a
      // rejected new password with 400. password/change uses 400 for the former.
      const wrongCurrent = PU_API ? err.status === 400 : err.status === 401 || err.status === 403;
      fieldError(wrongCurrent ? cur : nw, wrongCurrent && !PU_API ? "That isn't your current password." : err.message);
    } finally {
      restore();
    }
  });

  if (PU_API) loadSessions();
  else {
    document.getElementById("sessions-card").remove();
    document.querySelector("[data-page-sub]").textContent = "Change your password.";
  }

  const del = document.getElementById("delete-account");
  if (!PU_API) {
    del.closest(".danger-zone").remove();
    return;
  }
  if (account && isBillingExempt(account)) {
    del.disabled = true;
    del.title = "Staff and demo accounts are removed by an admin.";
  }
  del.addEventListener("click", async () => {
    const ok = await dialog({
      title: "Delete your account?",
      body: "This ends your membership now and deletes your account and workspaces. It can't be undone.",
      html: `<div class="field"><label for="dlg-pw">Your password</label><input class="input" id="dlg-pw" type="password" autocomplete="current-password"></div>`,
      okLabel: "Delete account",
      danger: true,
      confirmText: "delete my account",
      onConfirm: async (root) => {
        const pw = root.querySelector("#dlg-pw").value;
        if (!pw) throw new Error("Enter your password.");
        try {
          await api("/api/users/me/delete", { method: "POST", body: { password: pw, confirm: root.querySelector("#dlg-confirm").value } });
        } catch (err) {
          if (err.missingRoute) throw new Error("Deleting accounts here isn't available yet. Email support@auraengine.com and we'll do it for you.");
          throw err;
        }
      },
    });
    if (ok) location.href = "index.html?deleted=1";
  });
}
