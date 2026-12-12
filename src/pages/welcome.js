// After registration: one decision, taken immediately. The charge terms sit next
// to the button at body size (card-network and ROSCA rules).
import { api, fmtDate, fmtMoney, hasPlanAccess, loadAccountCached, loadMe, startCheckout } from "../lib/api.js";
import { busy } from "../lib/ui.js";

export async function initWelcome() {
  const user = await loadMe();
  if (user?.firstName) document.getElementById("welcome-h1").textContent = `Welcome to AURA, ${user.firstName}`;

  const account = await loadAccountCached();
  if (account && hasPlanAccess(account)) return location.replace("dashboard.html");

  const btn = document.getElementById("welcome-start");
  const terms = document.getElementById("welcome-terms");
  let plan = null;
  try {
    ({ plans: [plan] = [] } = await api("/api/plans"));
  } catch {}
  if (plan) {
    const price = fmtMoney(plan.amountCents, plan.currency);
    const per = plan.interval === "year" ? "year" : "month";
    document.getElementById("welcome-price").textContent = `${price} / ${per}`;
    if (plan.trialDays > 0) {
      const first = fmtDate(Date.now() + plan.trialDays * 86400000);
      terms.innerHTML = `<b>Free until ${first}.</b> Then ${price} a ${per} until you cancel. Cancel any time in Billing.`;
    } else {
      btn.textContent = "Start membership";
      terms.innerHTML = `<b>${price} a ${per}, starting today.</b> Renews until you cancel. Cancel any time in Billing.`;
    }
  } else {
    terms.textContent = "Stripe shows the exact terms before you confirm.";
  }

  btn.addEventListener("click", async () => {
    const restore = busy(btn, "Opening checkout…");
    try {
      await startCheckout();
    } catch (err) {
      restore();
      const e = document.getElementById("welcome-error");
      e.textContent = err.message;
      e.hidden = false;
    }
  });
}
