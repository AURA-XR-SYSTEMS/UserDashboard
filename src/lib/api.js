// src/lib/api.js
const BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");

// Ask AURA — the browser app. Lower barrier to entry than the desktop client,
// so it's the fastest path from "signed up" to "saw the product work".
export const ASKAURA_URL = (
  import.meta.env.VITE_ASKAURA_URL || "https://askaura.auraengine.com/"
).replace(/\/$/, "");

/** Send the user to Stripe checkout. Throws with a readable message. */
export async function startCheckout() {
  const { url } = await api("/api/subscriptions/checkout", { method: "POST" });
  if (!url) throw new Error("Checkout response missing redirect URL");
  window.location.href = url;
}

/** Escape text for innerHTML (team names and emails are user-typed). */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

export function fmtInt(n) {
  return Number(n || 0).toLocaleString();
}

/** One date format everywhere: "Dec 11, 2026". */
export function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Whole days since a date (0 on the day itself). */
export function daysSince(value) {
  if (!value) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86400000));
}

/**
 * Call an endpoint that may not be deployed yet. Resolves null when it's missing so the
 * page can hide that feature instead of showing an error.
 */
export async function apiOptional(path, opts) {
  try {
    return await api(path, opts);
  } catch (err) {
    if (err.missingRoute) return null;
    throw err;
  }
}

/**
 * Open Stripe's billing portal, optionally straight at one flow
 * ("payment_method_update" | "subscription_cancel"). Servers that predate flows
 * ignore the body and open the portal's home page.
 */
export async function openBillingPortal(flow = null) {
  const { url } = await api("/api/subscriptions/portal", {
    method: "POST",
    body: flow ? { flow } : undefined,
  });
  if (!url) throw new Error("Billing didn't return a link. Please try again.");
  window.location.href = url;
}

export function fmtMoney(cents, currency = "usd") {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: String(currency || "usd").toUpperCase(),
  }).format(Number(cents || 0) / 100);
}

// Account types entitled to the product without a Stripe subscription. Kept in
// sync with User.is_billing_exempt() in the UserService domain layer.
const BILLING_EXEMPT_TYPES = [
  "testing",
  "demo_user",
  "demo_admin",
  "admin",
  "security",
];

/**
 * May this account use the product?
 *
 * Prefer passing the whole account object: the API now returns a server-computed
 * `hasPlanAccess`, which is authoritative. The status/userType arguments are a
 * fallback for callers that only hold those fields.
 *
 * Billing status alone is NOT sufficient - it misses billing-exempt types, and
 * treating it as the only gate is what forced internal testers through real
 * Stripe checkouts.
 */
export function hasPlanAccess(statusOrAccount, userType) {
  if (statusOrAccount && typeof statusOrAccount === "object") {
    const account = statusOrAccount;
    if (typeof account.hasPlanAccess === "boolean") return account.hasPlanAccess;
    return hasPlanAccess(account.billing?.status, account.userType);
  }
  if (BILLING_EXEMPT_TYPES.includes(userType)) return true;
  return ["active", "trialing"].includes(statusOrAccount);
}

/**
 * Has access without a subscription, so must never be shown trial/checkout copy
 * — the server rejects checkout for these accounts.
 */
export function isBillingExempt(account) {
  return BILLING_EXEMPT_TYPES.includes(account?.userType);
}

// Pages reachable without a session. Single source of truth: loadMe uses it to
// decide whether a failed /api/me should bounce to sign-in, and main.js uses it
// to keep authenticated-only chrome (the Ask AURA banner) off public pages.
const PUBLIC_PATHS = [
  "/",
  "/index.html",
  "/forgot-password.html",
  "/reset-password.html",
  "/join.html",
];

export function isPublicPage(path = window.location.pathname) {
  return PUBLIC_PATHS.some((p) => path.endsWith(p));
}

// Pages that show one person's account. Plans, downloads, docs and tutorials
// aren't here: they stay readable signed out.
const SESSION_PATHS = [
  "/dashboard.html",
  "/account.html",
  "/security.html",
  "/billing.html",
  "/team.html",
  "/welcome.html",
];

function isSessionPage(path = window.location.pathname) {
  return SESSION_PATHS.some((p) => path.endsWith(p));
}

const SIGN_IN_TRIP = "aura-sign-in-trip";

/**
 * Off to sign in, coming back to this page afterwards. Returns false, and stays,
 * when this page already sent us there in the last minute: the session is fine
 * by /api/me but this page still can't use it, and another trip wouldn't help.
 */
export function redirectToSignIn() {
  const page = window.location.pathname.split("/").pop();
  try {
    const last = JSON.parse(sessionStorage.getItem(SIGN_IN_TRIP) || "null");
    if (last && last.page === page && Date.now() - last.at < 60_000) return false;
    sessionStorage.setItem(SIGN_IN_TRIP, JSON.stringify({ page, at: Date.now() }));
  } catch {}
  window.location.replace(`index.html?next=${encodeURIComponent(page)}`);
  return true;
}

export async function api(path, opts = {}) {
  const url = path.startsWith("http") ? path : `${BASE}${path}`;
  const res = await fetch(url, {
    method: opts.method || "GET",
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    headers: opts.body
      ? { "Content-Type": "application/json", ...(opts.headers || {}) }
      : opts.headers,
    credentials: "include", // keep cookie auth behavior
  });

  if (!res.ok) {
    let msg = res.statusText;
    let gatewayMiss = false;
    try {
      const body = await res.json();
      // API Gateway answers a route it doesn't know with 403 and this message.
      gatewayMiss = res.status === 403 && body.message === "Missing Authentication Token";
      // Newer routes answer {detail: {code, message}}; older ones a string.
      const detail = body.detail;
      msg = body.error || (detail && typeof detail === "object" ? detail.message : detail) || msg;
    } catch {}
    const err = new Error(msg);
    err.status = res.status;
    // The endpoint isn't deployed here yet: callers hide the feature or fall back.
    err.missingRoute = res.status === 404 || res.status === 405 || gatewayMiss;
    throw err;
  } else if (res.status == 204) return {};
  else return res.json();
}

export async function loadMe() {
  try {
    const { user } = await api("/api/me");
    console.log("Found user in loadMe...", user);
    // Signed out answers 200 with no user, so an expired session lands here.
    if (!user && isSessionPage()) redirectToSignIn();
    return user;
  } catch (error) {
    console.log("Caught error in loadMe...", error);
    if (!isPublicPage()) {
      window.location.href = "index.html";
      // TODO - show some type of alert to explain why they were redirected
    }
  }
}

// Several page modules plus the Ask AURA banner all need billing status on the
// same paint. Memoize the in-flight promise so one page load makes one call.
let accountPromise = null;

export function loadAccountCached() {
  if (!accountPromise) accountPromise = loadAccount();
  return accountPromise;
}

export function invalidateAccountCache() {
  accountPromise = null;
}

export async function loadAccount() {
  try {
    const { account } = await api("/api/account");
    document.querySelectorAll("[data-requires-plan]").forEach((n) => {
      if (!hasPlanAccess(account)) {
        n.disabled = true;
      }
    });
    return account;
  } catch (error) {
    console.log("Caught error in loadAccount...", error);
    // TODO - handle scenario where user might be authenticated, but there was a problem
    // with their account
  }
}

export async function onForgotSubmit(email, onSuccess, onErr) {
  try {
    await api("/api/auth/forgot", {
      method: "POST",
      body: { email },
    });
    onSuccess(email);
  } catch (err) {
    if (err?.status === 429) {
      // TODO - handle rate limiting
    }
    else if (err) {
      onErr();
    }
  }
}
