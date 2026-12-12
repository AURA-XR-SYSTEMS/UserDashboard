// Sign in and create account: one centred card, two panels.
import { api } from "../lib/api.js";
import { busy } from "../lib/ui.js";

/** Where to go after signing in: a page of this site by file name, never a URL. */
function nextPage() {
  const next = new URLSearchParams(location.search).get("next");
  return next && /^[a-z-]+\.html$/.test(next) ? next : null;
}

// The API is on another site, so the session is a third-party cookie. Safari,
// Brave and private windows refuse those: sign-in answers 200 and nothing sticks.
function cookieRefusedMessage(mode) {
  const lead = mode === "register" ? "Your account is created, but your" : "Your";
  const end = mode === "register" ? "then sign in" : "and sign in again";
  return `${lead} browser blocked the cookie that keeps you signed in. Please use Chrome or Edge, or allow third-party cookies in your browser's settings, ${end}.`;
}

function normalizeAuthError(err) {
  const text = (err?.message || "").toLowerCase();
  if (err?.status === 401 || text.includes("invalid credentials") || text.includes("incorrect")) {
    return "That email and password don't match. Try again, or reset your password.";
  }
  if (err?.status === 429 || text.includes("429")) return "Too many attempts. Please wait a minute and try again.";
  if (text.includes("network") || text.includes("failed to fetch")) return "We couldn't reach AURA. Check your connection and try again.";
  return err?.message || "Sign-in failed. Please try again.";
}

function showPanel(which) {
  document.querySelectorAll("[data-auth-panel]").forEach((p) => (p.hidden = p.dataset.authPanel !== which));
  document.title = `${which === "register" ? "Create account" : "Sign in"} · AURA`;
  const first = document.querySelector(`[data-auth-panel="${which}"] input`);
  first?.focus();
}

async function handleAuth(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const mode = form.dataset.mode || "login";
  const errorEl = form.querySelector("[data-auth-error]");
  errorEl.hidden = true;

  const email = form.querySelector('input[name="email"]');
  const password = form.querySelector('input[name="password"]');
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) {
    errorEl.textContent = "Enter an email like you@company.com.";
    errorEl.hidden = false;
    email.setAttribute("aria-invalid", "true");
    return email.focus();
  }
  if (!password.value) {
    errorEl.textContent = "Enter your password.";
    errorEl.hidden = false;
    return password.focus();
  }

  const body = Object.fromEntries(new FormData(form).entries());
  const restore = busy(form.querySelector('button[type="submit"]'), mode === "register" ? "Creating account…" : "Signing in…");
  try {
    await api(mode === "register" ? "/api/auth/register" : "/api/auth/login", { method: "POST", body });
    const { user } = await api("/api/me");
    if (!user) throw new Error(cookieRefusedMessage(mode));
    // A brand-new account goes to the membership offer while intent is highest.
    location.assign(mode === "register" ? "/welcome.html" : `/${nextPage() || "dashboard.html"}`);
  } catch (err) {
    restore();
    errorEl.textContent = normalizeAuthError(err);
    errorEl.hidden = false;
    password.value = "";
    password.setAttribute("aria-invalid", "true");
    password.focus();
  }
}

export function initSignin() {
  document.querySelectorAll("[data-auth-form]").forEach((f) => {
    f.addEventListener("submit", handleAuth);
    f.addEventListener("input", (e) => {
      e.target.removeAttribute("aria-invalid");
      const err = f.querySelector("[data-auth-error]");
      if (err && !err.dataset.sticky) err.hidden = true;
    });
  });
  document.querySelectorAll("[data-auth-switch]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const which = a.dataset.authSwitch;
      history.replaceState(null, "", which === "register" ? "#register" : location.pathname + location.search);
      showPanel(which);
    })
  );
  // auraengine.com's Download button sends new users here as /#register
  showPanel(location.hash === "#register" ? "register" : "login");
  if (nextPage()) {
    const notice = document.querySelector('[data-auth-panel="login"] [data-auth-error]');
    notice.textContent = "Your session ended. Please sign in again.";
    notice.hidden = false;
  }
}
