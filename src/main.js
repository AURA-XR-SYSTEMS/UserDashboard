// Entry for every page. Each page names itself with <body data-page="…">.
import "./styles.css";
import { isPublicPage, loadMe } from "./lib/api.js";
import { LOGO_SVG } from "./lib/brand.js";
import { renderShell } from "./lib/shell.js";
import { bindThemeSwitches, themeSwitchHTML } from "./lib/theme.js";
import { initLegalGate } from "./pages/legal-gate.js";

const ALLOW_DEBUG_LOGS = import.meta.env.VITE_ALLOW_DEBUG_LOGS === "true";
const originalConsoleLog = console.log;
console.log = function (...args) {
  if (ALLOW_DEBUG_LOGS) originalConsoleLog.apply(console, [`[${new Date().toISOString()}]`, ...args]);
};

const PAGES = {
  signin: () => import("./pages/signin.js").then((m) => m.initSignin()),
  welcome: () => import("./pages/welcome.js").then((m) => m.initWelcome()),
  overview: () => import("./pages/dashboard.js").then((m) => m.initDashboard()),
  downloads: () => import("./pages/downloads.js").then((m) => m.initDownloads()),
  learn: () => import("./pages/tutorials.js").then((m) => m.initTutorials()),
  profile: () => import("./pages/account.js").then((m) => m.initAccount()),
  security: () => import("./pages/security.js").then((m) => m.initSecurity()),
  members: () => import("./pages/team.js").then((m) => m.initTeam()),
  billing: () => import("./pages/billing.js").then((m) => m.initBilling()),
  join: () => import("./pages/join.js").then((m) => m.initJoin()),
  forgot: () => import("./pages/forgot-password.js").then((m) => m.initForgotPassword()),
  reset: () => import("./pages/reset-password.js").then((m) => m.initResetPassword()),
};

document.addEventListener("DOMContentLoaded", () => {
  // Signed-in pages: loadMe sends people without a session to sign in.
  if (!isPublicPage()) loadMe();

  document.querySelectorAll("[data-logo]").forEach((n) => (n.innerHTML = LOGO_SVG));
  const corner = document.querySelector("[data-corner-theme]");
  if (corner) corner.innerHTML = themeSwitchHTML();
  renderShell();
  bindThemeSwitches();
  if (document.querySelector("[data-legal-gate], [data-legal-view]")) initLegalGate();

  const init = PAGES[document.body.dataset.page];
  if (init) init().catch((err) => console.error(err));
});
