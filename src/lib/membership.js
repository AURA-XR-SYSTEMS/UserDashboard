// Plain words for membership state, shared by every page.
import { fmtDate, fmtMoney, hasPlanAccess, isBillingExempt } from "./api.js";

/**
 * kind: exempt | none | trial | active | cancelling | pastdue | ended
 * badge: [label, class]
 */
export function membershipState(account) {
  if (!account) return { kind: "none", badge: ["", ""], line: "" };
  const { billing = {}, subscription: sub } = account;
  const status = billing.status;
  if (isBillingExempt(account)) {
    return { kind: "exempt", badge: ["Included", "ok"], line: `Full access with your ${account.userType} account. Nothing to bill.` };
  }
  if (!sub || status === "onboarding") {
    return {
      kind: "none",
      badge: ["No membership", ""],
      line: billing.trialAvailable ? "Not started. Your first month is free." : "Not started.",
    };
  }
  const price = `${fmtMoney(sub.amountCents, sub.currency)}`;
  if (status === "past_due" || status === "unpaid" || status === "paused") {
    return { kind: "pastdue", badge: ["Payment failed", "er"], line: "Your last payment didn't go through. Update your card to keep access." };
  }
  if (status === "canceled") {
    return { kind: "ended", badge: ["Ended", ""], line: `Ended ${fmtDate(sub.currentPeriodEnd)}.` };
  }
  if (sub.cancelAtPeriodEnd && hasPlanAccess(account)) {
    const end = status === "trialing" ? sub.trialEnd : sub.currentPeriodEnd;
    return { kind: "cancelling", badge: [`Ends ${fmtDate(end)}`, "wn"], line: `Ends ${fmtDate(end)} · no further charges`, end };
  }
  if (status === "trialing") {
    return { kind: "trial", badge: ["Free month", "ac"], line: `Free until ${fmtDate(sub.trialEnd)}, then ${price} a ${sub.interval || "month"}`, end: sub.trialEnd };
  }
  if (status === "active") {
    return { kind: "active", badge: ["Active", "ok"], line: `Renews ${fmtDate(sub.currentPeriodEnd)} · ${price}`, end: sub.currentPeriodEnd };
  }
  return { kind: "pastdue", badge: ["Needs attention", "wn"], line: "Your membership needs attention. Check Billing." };
}

export function badgeHTML([label, cls]) {
  return label ? `<span class="badge ${cls}">${label}</span>` : "";
}
