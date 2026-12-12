// Overview: membership, products, recent workspaces, tutorials.
import { ASKAURA_URL, apiOptional, daysSince, esc, fmtDate, hasPlanAccess, loadAccountCached, startCheckout } from "../lib/api.js";
import { TUTORIALS } from "../lib/brand.js";
import { PU_API } from "../lib/features.js";
import { badgeHTML, membershipState } from "../lib/membership.js";
import { renderPastDueBanner } from "../lib/shell.js";
import { busy, toast } from "../lib/ui.js";
import { tutorialTileHTML, markWatchedOnClick } from "./tutorials.js";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

async function goCheckout(btn) {
  const restore = busy(btn, "Opening checkout…");
  try {
    await startCheckout();
  } catch (err) {
    restore();
    toast(err.message, { error: true });
  }
}

function gettingStarted(account, state, watched) {
  const mount = document.getElementById("getting-started");
  if (state.kind !== "none") return;
  const hasWs = (account.workspaces || []).length > 0;
  const steps = [
    { done: true, label: "Create your account" },
    { done: false, label: account.billing?.trialAvailable ? "Start your free month" : "Start your membership", action: `<button class="btn primary sm" type="button" data-start>Start</button>` },
    { done: hasWs, label: "Download AURA ENGINE", action: `<a href="downloads.html">Downloads</a>` },
    { done: watched.length > 0, label: "Watch the interface tour", action: `<a href="tutorials.html">Learn</a>` },
  ];
  const done = steps.filter((s) => s.done).length;
  mount.innerHTML = `
    <section class="card card-pad steps">
      <div class="section-head" style="margin-bottom:6px"><h2>Get started</h2><span class="small muted">${done} of ${steps.length} done</span></div>
      ${steps.map((s) => `
        <div class="list-row">
          <span class="step-mark${s.done ? " done" : ""}" aria-hidden="true">${s.done ? "✓" : ""}</span>
          <span class="grow${s.done ? " step-done" : ""}">${s.label}</span>
          ${s.done ? "" : s.action || ""}
        </div>`).join("")}
    </section>`;
  mount.querySelector("[data-start]")?.addEventListener("click", (e) => goCheckout(e.currentTarget));
}

function membershipCard(account, state) {
  const el = document.getElementById("membership-card");
  const cta = state.kind === "none"
    ? `<button class="btn primary" type="button" data-start>${account.billing?.trialAvailable ? "Start free month" : "Start membership"}</button>`
    : state.kind === "exempt" ? "" : `<a class="btn" href="billing.html">Billing</a>`;
  el.innerHTML = `
    <div class="card-row">
      <div class="grow"><div style="display:flex;align-items:center;gap:8px"><h2>AURA Membership</h2>${badgeHTML(state.badge)}</div><div class="sub">${esc(state.line)}</div></div>
      ${cta}
    </div>`;
  el.querySelector("[data-start]")?.addEventListener("click", (e) => goCheckout(e.currentTarget));
}

function stats(account, watched) {
  const ws = account.workspaces || [];
  const last = ws.map((w) => w.updatedAt || w.createdAt).filter(Boolean).sort().pop();
  const days = daysSince(account.createdAt);
  const pct = Math.round((watched.length / TUTORIALS.length) * 100);
  document.getElementById("stats").innerHTML = `
    <section class="grid-stats">
      <div class="stat"><div class="k">Your time on AURA</div><div class="v">${days} ${days === 1 ? "day" : "days"}</div><div class="small muted">Since ${fmtDate(account.createdAt)}</div></div>
      <div class="stat"><div class="k">Workspaces</div><div class="v">${ws.length}</div><div class="small muted">${last ? `Last edited ${fmtDate(last)}` : "None yet"}</div></div>
      ${watched.ready ? `<div class="stat"><div class="k">Tutorials watched</div><div class="v">${watched.length} <small>of ${TUTORIALS.length}</small></div><div class="bar"><div style="width:${pct}%"></div></div></div>` : ""}
    </section>`;
}

function askAura(account, state) {
  const el = document.getElementById("askaura-action");
  if (hasPlanAccess(account)) {
    el.innerHTML = `<a class="btn primary" href="${ASKAURA_URL}" target="_blank" rel="noopener">Open Ask AURA ↗</a>`;
  } else if (state.kind === "pastdue") {
    el.innerHTML = `<span class="muted">Paused until your payment is updated.</span>`;
  } else {
    el.innerHTML = `<span class="muted">Included with membership.</span>`;
  }
}

function workspaces(account) {
  const ws = [...(account.workspaces || [])]
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
    .slice(0, 6);
  if (!ws.length) return;
  document.getElementById("workspaces").innerHTML = `
    <section>
      <div class="section-head"><h2>Recent workspaces</h2><span class="small muted">Open them in AURA ENGINE</span></div>
      <div class="grid-cards">
        ${ws.map((w) => `
          <div class="tile">
            <div class="ws-thumb">${w.thumbnailUrl ? `<img src="${esc(w.thumbnailUrl)}" alt="" loading="lazy">` : placeholderMap(w.name)}</div>
            <div class="tile-body"><div style="font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(w.name || "Untitled workspace")}</div><div class="small muted">Edited ${fmtDate(w.updatedAt || w.createdAt)}</div></div>
          </div>`).join("")}
      </div>
    </section>`;
}

/** A quiet drawn map for workspaces without a saved thumbnail, varied by name. */
function placeholderMap(name = "") {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const dx = -(h % 60), dy = (h >> 6) % 30 - 15, px = 60 + (h % 120), py = 40 + ((h >> 3) % 50);
  return `<svg viewBox="0 0 240 120" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g transform="translate(${dx} ${dy})"><g fill="none" stroke="var(--t2)" stroke-opacity=".25"><path d="M-40 30 C20 10 70 40 130 22 S230 0 300 16"/><path d="M-40 60 C30 40 80 70 140 52 S240 30 300 44"/><path d="M-40 150 C30 128 90 150 150 132 S250 110 300 122"/></g><path d="M-40 96 C20 84 60 110 120 94 S220 70 300 82" fill="none" stroke="var(--ac)" stroke-opacity=".5" stroke-width="7"/><g fill="var(--tx)" fill-opacity=".12"><rect x="40" y="56" width="22" height="18" rx="2"/><rect x="68" y="50" width="16" height="26" rx="2"/><rect x="150" y="110" width="26" height="16" rx="2"/><rect x="182" y="104" width="18" height="22" rx="2"/></g></g><circle cx="${px}" cy="${py}" r="5" fill="var(--ac)"/></svg>`;
}

export async function initDashboard() {
  const account = await loadAccountCached();
  if (!account) return;
  const first = account.firstName;
  document.querySelector("[data-page-title]").textContent = first ? `${greeting()}, ${first}` : "Overview";
  const state = membershipState(account);
  renderPastDueBanner(account, document.querySelector("[data-pastdue]"));

  let watched = [];
  watched.ready = false;
  try {
    const progress = PU_API ? await apiOptional("/api/users/me/progress") : null;
    if (progress) {
      watched = progress.tutorialsWatched || [];
      watched.ready = true;
    }
  } catch {}

  gettingStarted(account, state, watched);
  membershipCard(account, state);
  if (state.kind !== "none") stats(account, watched);
  askAura(account, state);
  workspaces(account);
  const strip = document.getElementById("learn-strip");
  strip.innerHTML = TUTORIALS.slice(0, 3).map((t) => tutorialTileHTML(t, watched.includes(t.id))).join("");
  markWatchedOnClick(strip);
}
