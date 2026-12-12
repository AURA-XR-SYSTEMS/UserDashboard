// Downloads: the recommended installer behind the Terms/Privacy gate.
import { hasPlanAccess, loadAccountCached } from "../lib/api.js";
import { INSTALLER, MAC_TEST_BUILD } from "../lib/brand.js";
import { membershipState } from "../lib/membership.js";
import { renderPastDueBanner } from "../lib/shell.js";

export async function initDownloads() {
  document.querySelectorAll("[data-installer]").forEach((a) => (a.href = INSTALLER.url));
  document.querySelectorAll("[data-installer-version]").forEach((n) => (n.textContent = INSTALLER.version));
  const account = await loadAccountCached();
  if (!account) return;
  showMacTestBuild(account);
  renderPastDueBanner(account, document.querySelector("[data-pastdue]"));
  document.querySelectorAll("[data-my-email]").forEach((n) => (n.textContent = account.email));
  const note = document.getElementById("dl-note");
  const state = membershipState(account);
  if (hasPlanAccess(account)) {
    note.textContent = `Sign in with ${account.email} when the launcher opens.`;
  } else if (state.kind === "pastdue") {
    note.textContent = "Engine sign-in is paused until your payment is updated.";
  } else {
    note.innerHTML = `The download is free. Signing in to the engine needs a membership${account.billing?.trialAvailable ? ", and your first month is free" : ""}. <a href="billing.html">Start it in Billing</a>.`;
  }
}

// The unsigned Mac test build: filled in and unhidden only for MAC_TEST_BUILD.accountTypes.
function showMacTestBuild(account) {
  const card = document.getElementById("mac-testing");
  if (!card || !MAC_TEST_BUILD.accountTypes.includes(account.userType)) return;
  card.querySelectorAll("[data-mac-url]").forEach((a) => (a.href = MAC_TEST_BUILD.url));
  card.querySelectorAll("[data-mac-version]").forEach((n) => (n.textContent = MAC_TEST_BUILD.version));
  card.querySelectorAll("[data-mac-minos]").forEach((n) => (n.textContent = MAC_TEST_BUILD.minOs));
  card.querySelectorAll("[data-mac-size]").forEach((n) => (n.textContent = MAC_TEST_BUILD.sizeLabel));
  card.querySelectorAll("[data-mac-sha]").forEach((n) => (n.textContent = MAC_TEST_BUILD.sha256));
  card.hidden = false;
}
