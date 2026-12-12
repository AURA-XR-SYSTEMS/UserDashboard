// The signed-in app frame: grouped sidebar, theme switch, who's signed in.
// Pages put <aside data-shell></aside> next to <main>; this fills it.
import { api, loadAccountCached } from "./api.js";
import { LOGO_SVG } from "./brand.js";
import { membershipState } from "./membership.js";
import { bindThemeSwitches, themeSwitchHTML } from "./theme.js";

const NAV = [
  { items: [["dashboard.html", "Overview"]] },
  { label: "Product", items: [["downloads.html", "Downloads"], ["tutorials.html", "Learn"]] },
  { label: "Account", items: [["account.html", "Profile"], ["security.html", "Security"]] },
  { label: "Team", items: [["team.html", "Members"], ["billing.html", "Billing"]] },
];

function current() {
  const page = location.pathname.split("/").pop() || "dashboard.html";
  if (page === "plans.html") return "billing.html";
  if (page === "docs.html") return "tutorials.html";
  return page;
}

export function renderShell() {
  const host = document.querySelector("[data-shell]");
  if (!host) return;
  const here = current();
  host.classList.add("side");
  host.innerHTML = `
    <a class="logo" href="dashboard.html">${LOGO_SVG}AURA <span>Account</span></a>
    <nav class="nav" aria-label="Main">
      ${NAV.map((g) => `
        <div class="nav-group">
          ${g.label ? `<div class="nav-label">${g.label}</div>` : ""}
          ${g.items.map(([href, label]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""} data-nav="${href}"${href === "team.html" && here !== href ? " hidden" : ""}>${label}</a>`).join("")}
        </div>`).join("")}
    </nav>
    <div class="side-foot">
      <div class="side-theme"><span class="small muted">Theme</span>${themeSwitchHTML()}</div>
      <div class="side-user">
        <div class="avatar" data-shell-initials aria-hidden="true"></div>
        <div class="who"><div data-shell-name>&nbsp;</div><div class="small muted" data-shell-email></div></div>
        <button class="btn ghost icon" type="button" data-logout aria-label="Sign out" title="Sign out">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/></svg>
        </button>
      </div>
    </div>`;
  bindThemeSwitches(host);
  host.querySelector("[data-logout]").addEventListener("click", logout);

  revealMembers(host);
  loadAccountCached().then((account) => {
    if (!account) return;
    const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || account.email;
    host.querySelector("[data-shell-name]").textContent = name;
    host.querySelector("[data-shell-email]").textContent = account.email || "";
    host.querySelector("[data-shell-initials]").textContent =
      ((account.firstName || "")[0] || "") + ((account.lastName || "")[0] || "") || (account.email || "?")[0].toUpperCase();
    if (membershipState(account).kind === "pastdue") {
      host.querySelector('[data-nav="billing.html"]')?.insertAdjacentHTML("beforeend", '<span class="dot" aria-label="needs attention"></span>');
    }
  });
}

/**
 * Members shows only to someone on a team, or once team plans are on sale
 * (the team plan ships dark until its Stripe prices exist).
 */
async function revealMembers(host) {
  const link = host.querySelector('[data-nav="team.html"]');
  if (!link || !link.hidden) return;
  // One answer per browser session, so each page load doesn't repeat the calls.
  const KEY = "aura-members-visible";
  let show = null;
  try { show = sessionStorage.getItem(KEY); } catch {}
  if (show === null) {
    show = "0";
    try {
      const { team } = await api("/api/teams/me");
      if (team) show = "1";
      else {
        await api("/api/teams/pricing");
        show = "1";
      }
    } catch {
      // Not reachable or nothing on sale: keep it hidden.
    }
    try { sessionStorage.setItem(KEY, show); } catch {}
  }
  link.hidden = show !== "1";
}

/** Payment-failed banner, on every signed-in page until it's fixed. */
export function renderPastDueBanner(account, mount) {
  if (!mount || membershipState(account).kind !== "pastdue") return;
  mount.innerHTML = `
    <div class="banner er" role="alert">
      <div class="grow"><strong>Payment failed.</strong> We couldn't charge your card. Update it to keep Ask AURA and engine sign-in.</div>
      <button class="btn danger" type="button" data-fix-payment>Update payment</button>
    </div>`;
  mount.querySelector("[data-fix-payment]").addEventListener("click", async (e) => {
    const { openBillingPortal } = await import("./api.js");
    const { busy, toast } = await import("./ui.js");
    const restore = busy(e.currentTarget, "Opening…");
    openBillingPortal("payment_method_update").catch((err) => { restore(); toast(err.message, { error: true }); });
  });
}

export async function logout() {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } catch {
    // Even if the server call fails, finish signing out locally.
  }
  location.href = "index.html";
}

