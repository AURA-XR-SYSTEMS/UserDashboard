// Invitee sign-up: the link in a team invite lands here (join.html#invite=<token>).
// The token sits in the URL fragment, so it never reaches a server or a log; it
// goes to the API only in a POST body.
import { api, esc, loadMe } from "../lib/api.js";
import { busy } from "../lib/ui.js";

function tokenFromHash() {
  const m = /(?:^|[#&])invite=([^&]+)/.exec(location.hash);
  return m ? decodeURIComponent(m[1]) : "";
}

function setHead(title, sub) {
  document.getElementById("join-title").textContent = title;
  document.getElementById("join-sub").textContent = sub;
}

async function join(token, el) {
  const res = await api("/api/teams/join", { method: "POST", body: { token } });
  // The token is spent; drop it from the address bar.
  history.replaceState(null, "", "join.html");
  setHead(`You're on ${res.team.name}`, "Your seat is active. Download AURA ENGINE and sign in with this account.");
  el.innerHTML = `
    ${res.personalPlanActive ? `<div class="notice" style="margin-bottom:16px">You also pay for your own membership. Your team seat covers you now, so you can cancel yours in <a href="billing.html">Billing</a>.</div>` : ""}
    <div class="form"><a class="btn primary lg" href="downloads.html">Go to downloads</a><a class="btn ghost lg" href="dashboard.html">Open your account</a></div>`;
}

function authForms(invite) {
  return `
    <form class="form" data-join-form="register" novalidate>
      <div class="form-row">
        <div class="field"><label for="j-first">First name</label><input class="input" id="j-first" name="first_name" autocomplete="given-name"></div>
        <div class="field"><label for="j-last">Last name</label><input class="input" id="j-last" name="last_name" autocomplete="family-name"></div>
      </div>
      <div class="field"><label for="j-email">Email</label><input class="input" id="j-email" name="email" type="email" readonly value="${esc(invite.email)}"></div>
      <div class="field"><label for="j-pw">Password</label><input class="input" id="j-pw" name="password" type="password" autocomplete="new-password" placeholder="Create a password"></div>
      <div class="banner er" data-join-error hidden></div>
      <button class="btn primary lg" type="submit">Create account and join</button>
      <p class="switch" style="margin-top:4px">Already have an AURA account? <a href="#" data-join-switch="login">Sign in and join</a></p>
    </form>
    <form class="form" data-join-form="login" hidden novalidate>
      <div class="field"><label for="j-email2">Email</label><input class="input" id="j-email2" name="email" type="email" readonly value="${esc(invite.email)}"></div>
      <div class="field"><label for="j-pw2">Password</label><input class="input" id="j-pw2" name="password" type="password" autocomplete="current-password"></div>
      <div class="banner er" data-join-error hidden></div>
      <button class="btn primary lg" type="submit">Sign in and join</button>
      <p class="switch" style="margin-top:4px">New to AURA? <a href="#" data-join-switch="register">Create an account</a></p>
    </form>`;
}

export async function initJoin() {
  const el = document.getElementById("join");
  if (!el) return;
  const token = tokenFromHash();
  if (!token) {
    setHead("This invite link is incomplete", "Ask the person who invited you to send the link again.");
    return;
  }

  let invite;
  try {
    invite = await api("/api/teams/invites/preview", { method: "POST", body: { token } });
  } catch (e) {
    setHead("This invite can't be used", e.message);
    el.innerHTML = `<a class="btn lg" style="width:100%" href="index.html">Go to sign in</a>`;
    return;
  }
  setHead(`Join ${invite.teamName} on AURA`, `${invite.inviterName} has a seat for you. It's for ${invite.email}.`);

  const me = await loadMe();
  if (me) {
    if (me.email.toLowerCase() !== invite.email.toLowerCase()) {
      el.innerHTML = `<div class="notice" style="margin-bottom:16px">You're signed in as <b>${esc(me.email)}</b>, but this invite is for <b>${esc(invite.email)}</b>. Sign out, then sign in or create an account with that address.</div>
        <button class="btn lg" style="width:100%" type="button" id="join-logout">Sign out</button>`;
      document.getElementById("join-logout").addEventListener("click", async () => {
        try { await api("/api/auth/logout", { method: "POST" }); } catch {}
        location.reload();
      });
      return;
    }
    el.innerHTML = `<div class="form"><button class="btn primary lg" type="button" id="join-now">Join as ${esc(me.email)}</button><div class="banner er" data-join-error hidden></div></div>`;
    const btn = document.getElementById("join-now");
    btn.addEventListener("click", async () => {
      const restore = busy(btn, "Joining…");
      try {
        await join(token, el);
      } catch (err) {
        restore();
        const e = el.querySelector("[data-join-error]");
        e.textContent = err.message;
        e.hidden = false;
      }
    });
    return;
  }

  el.innerHTML = authForms(invite);
  el.querySelectorAll("[data-join-switch]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      el.querySelectorAll("[data-join-form]").forEach((f) => (f.hidden = f.dataset.joinForm !== a.dataset.joinSwitch));
      el.querySelector(`[data-join-form="${a.dataset.joinSwitch}"] input:not([readonly])`)?.focus();
    })
  );
  el.querySelectorAll("[data-join-form]").forEach((form) =>
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = form.querySelector("[data-join-error]");
      errEl.hidden = true;
      const body = Object.fromEntries(new FormData(form).entries());
      if (!body.password) {
        errEl.textContent = "Enter a password.";
        errEl.hidden = false;
        return;
      }
      const register = form.dataset.joinForm === "register";
      const restore = busy(form.querySelector('button[type="submit"]'), register ? "Creating account…" : "Signing in…");
      try {
        await api(register ? "/api/auth/register" : "/api/auth/login", { method: "POST", body });
        await join(token, el);
      } catch (err) {
        restore();
        errEl.textContent = err.message;
        errEl.hidden = false;
      }
    })
  );
}
