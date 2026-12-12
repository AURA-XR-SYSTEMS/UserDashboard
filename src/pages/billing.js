// Billing: one page, in the order the leading portals use:
// plan → next charge → payment method → invoices → cancel.
// Card changes, invoices and cancelling happen in Stripe's portal.
import { api, apiOptional, esc, fmtDate, fmtMoney, loadAccountCached, openBillingPortal, redirectToSignIn, startCheckout } from "../lib/api.js";
import { badgeHTML, membershipState } from "../lib/membership.js";
import { renderPastDueBanner } from "../lib/shell.js";
import { busy, dialog, toast } from "../lib/ui.js";

function checkoutNotice() {
  const checkout = new URLSearchParams(location.search).get("checkout");
  const el = document.getElementById("checkout-notice");
  if (checkout === "success") el.innerHTML = `<div class="banner ok">Checkout complete. Your membership can take a few seconds to show here; refresh if it hasn't.</div>`;
  if (checkout === "cancelled") el.innerHTML = `<div class="banner">Checkout was cancelled. Nothing was charged.</div>`;
}

function portalButton(btn, flow) {
  btn.addEventListener("click", () => {
    const restore = busy(btn, "Opening Stripe…");
    openBillingPortal(flow).catch((err) => { restore(); toast(err.message, { error: true }); });
  });
}

const INCLUDED = ["Ask AURA in the browser", "AURA ENGINE 2.0 Beta sign-in", "Engine updates while you're a member", "Cancel any time, no fee"];

async function offerHTML(account) {
  let plan = null;
  try { ({ plans: [plan] = [] } = await api("/api/plans")); } catch {}
  const price = plan ? fmtMoney(plan.amountCents, plan.currency) : "";
  const per = plan?.interval === "year" ? "year" : "month";
  const trial = plan && plan.trialDays > 0;
  const firstCharge = trial ? fmtDate(Date.now() + plan.trialDays * 86400000) : null;
  const terms = !plan
    ? "Stripe shows the exact terms before you confirm."
    : trial
      ? `<b>Free until ${firstCharge}.</b> Then your card is charged ${price} each ${per} until you cancel. Cancel any time here; you keep access to the end of the period you paid for.`
      : `<b>${price} a ${per}, starting today.</b> Renews each ${per} until you cancel. Cancel any time here.`;
  return `
    <section class="card" style="display:flex;flex-wrap:wrap">
      <div style="flex:1 1 340px;padding:24px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h2>AURA Membership</h2>${trial ? '<span class="badge ac">First month free</span>' : ""}</div>
        ${plan ? `<div style="display:flex;align-items:baseline;gap:6px;margin:14px 0 4px"><span style="font-size:40px;font-weight:600;letter-spacing:-0.03em">${price}</span><span class="muted">/ ${per}${trial ? " after your free month" : ""}</span></div>` : ""}
        <p style="margin:14px 0 18px">${terms}</p>
        <div class="field-error" data-offer-error hidden></div>
        <button class="btn primary lg" type="button" data-start>${trial ? "Start free month" : "Start membership"}</button>
      </div>
      <div style="flex:1 1 240px;padding:24px;border-left:1px solid var(--ln);background:var(--bg);border-radius:0 8px 8px 0">
        <div style="font-weight:600;margin-bottom:12px">What's included</div>
        ${INCLUDED.map((i) => `<div style="display:flex;gap:8px;margin-bottom:8px"><span style="color:var(--ac)" aria-hidden="true">✓</span>${i}</div>`).join("")}
      </div>
    </section>`;
}

function subscriptionHTML(account, state) {
  const { billing = {}, subscription: sub } = account;
  const price = `${fmtMoney(sub.amountCents, sub.currency)}`;
  const per = sub.interval || "month";
  const next = {
    trial: ["First charge", fmtDate(sub.trialEnd), price],
    active: ["Next charge", fmtDate(sub.currentPeriodEnd), price],
    cancelling: ["Access ends", fmtDate(state.end), "No further charges"],
    pastdue: ["Payment due", "Now (Stripe is retrying)", price],
    ended: ["Ended", fmtDate(sub.currentPeriodEnd), "—"],
  }[state.kind] || ["Next charge", fmtDate(sub.currentPeriodEnd), price];
  const action = {
    pastdue: `<button class="btn danger" type="button" data-flow="payment_method_update">Update payment</button>`,
    cancelling: `<button class="btn" type="button" data-flow="">Keep membership</button>`,
    ended: `<button class="btn primary" type="button" data-start>Start membership</button>`,
  }[state.kind] || "";
  return `
    <section class="card">
      <div class="card-row" style="padding:20px">
        <div class="grow"><div class="small muted">Plan</div><div style="display:flex;align-items:center;gap:8px;margin-top:2px"><h2 style="font-size:16px">${esc(sub.name || "AURA Membership")}</h2>${badgeHTML(state.badge)}</div><div class="sub">${price} / ${per} · Ask AURA, engine sign-in and updates</div></div>
        ${action}
      </div>
      <div class="kv">
        <div><div class="k">${next[0]}</div><div class="v">${next[1]}</div></div>
        <div><div class="k">Amount</div><div class="v">${next[2]}</div></div>
        <div><div class="k">Billing period</div><div class="v">${per === "year" ? "Yearly" : "Monthly"}</div></div>
      </div>
    </section>
    ${state.kind === "ended" ? "" : `
    <section class="card">
      <div class="card-row"><div class="grow"><div class="small muted">Payment method</div><div>Card on file with Stripe</div></div><button class="btn" type="button" data-flow="payment_method_update">Update</button></div>
      <div class="card-row"><div class="grow"><div class="small muted">Invoices and billing details</div><div>Receipts, billing email and tax ID</div></div><button class="btn" type="button" data-flow="">View in Stripe</button></div>
    </section>`}
    ${state.kind === "trial" || state.kind === "active" ? `
    <section style="border-top:1px solid var(--ln);padding-top:20px;display:flex;align-items:center;gap:16px;flex-wrap:wrap">
      <div style="flex:1 1 280px"><h2 style="font-size:15px">Cancel membership</h2><p class="muted" style="margin-top:2px">You keep access until ${fmtDate(state.end)}. Nothing is deleted.</p></div>
      <button class="btn" type="button" data-cancel>Cancel membership…</button>
    </section>` : ""}`;
}

async function teamHTML() {
  let team = null;
  try { ({ team } = (await apiOptional("/api/teams/me")) || {}); } catch {}
  if (!team || team.status === "onboarding") return "";
  const canBill = ["owner", "admin", "billing"].includes(team.role);
  return `
    <section class="card">
      <div class="card-row">
        <div class="grow"><div class="small muted">Team plan</div><div style="font-weight:500">${esc(team.name)} · ${team.seatsUsed} of ${team.seats} seats used</div>
        <div class="small muted">${team.currentPeriodEnd ? `${team.cancelAtPeriodEnd ? "Ends" : "Renews"} ${fmtDate(team.currentPeriodEnd)}` : ""}${canBill ? "" : " · paid by your team"}</div></div>
        <a class="btn" href="team.html">Members</a>
      </div>
    </section>`;
}

export async function initBilling() {
  checkoutNotice();
  const host = document.getElementById("billing");
  const account = await loadAccountCached();
  if (!account) {
    if (redirectToSignIn()) host.innerHTML = `<div class="card card-pad">Your session ended. Taking you to sign in…</div>`;
    else host.innerHTML = `<div class="card card-pad">We couldn't confirm your sign-in for billing. Email support@auraengine.com and we'll sort it out.</div>`;
    return;
  }
  renderPastDueBanner(account, document.querySelector("[data-pastdue]"));
  const state = membershipState(account);

  let html;
  if (state.kind === "exempt") {
    html = `<section class="card"><div class="card-row"><div class="grow"><div style="display:flex;align-items:center;gap:8px"><h2>AURA Membership</h2>${badgeHTML(state.badge)}</div><div class="sub">${esc(state.line)}</div></div></div></section>`;
  } else if (state.kind === "none") {
    html = await offerHTML(account);
  } else {
    html = subscriptionHTML(account, state);
  }
  host.innerHTML = html + (await teamHTML());

  host.querySelectorAll("[data-flow]").forEach((b) => portalButton(b, b.dataset.flow || null));
  host.querySelector("[data-start]")?.addEventListener("click", async (e) => {
    const restore = busy(e.currentTarget, "Opening checkout…");
    try { await startCheckout(); } catch (err) {
      restore();
      const el = host.querySelector("[data-offer-error]");
      if (el) { el.textContent = err.message; el.hidden = false; } else toast(err.message, { error: true });
    }
  });
  host.querySelector("[data-cancel]")?.addEventListener("click", () =>
    dialog({
      title: "Cancel membership?",
      body: `Your membership stays active until ${fmtDate(state.end)}. After that:`,
      html: `<ul style="margin:0;padding-left:18px;color:var(--t2)"><li>Ask AURA stops on ${fmtDate(state.end)}</li><li>AURA ENGINE sign-in stops on ${fmtDate(state.end)}</li><li>Your workspaces are kept</li></ul><p class="small muted" style="margin-top:10px">Stripe confirms the cancellation on the next screen.</p>`,
      okLabel: "Continue to cancel",
      cancelLabel: "Keep membership",
      danger: true,
      onConfirm: () => openBillingPortal("subscription_cancel"),
    })
  );
}
