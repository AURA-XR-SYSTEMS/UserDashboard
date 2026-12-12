// Members: buy a team plan, invite people into seats, manage roles.
// Roles: owner | admin | billing | member. Servers that predate roles send only
// owner/member; the role menu then hides itself.
import { api, esc, fmtDate, fmtMoney, loadAccountCached } from "../lib/api.js";
import { renderPastDueBanner } from "../lib/shell.js";
import { busy, dialog, fieldError, openMenu, toast } from "../lib/ui.js";

const OPEN_SOON = `<section class="card card-pad"><h2>Team plans open soon</h2><p class="sub">To set up seats for your studio, firm or class now, email <a href="mailto:support@auraengine.com">support@auraengine.com</a>.</p></section>`;
const ROLE_LABEL = { owner: "Owner", admin: "Admin", billing: "Billing", member: "Member" };
const ROLE_HELP = {
  admin: "Invites and removes people, changes roles",
  billing: "Manages payment and invoices",
  member: "Uses AURA. Can't invite.",
};

function checkoutNotice() {
  const checkout = new URLSearchParams(location.search).get("checkout");
  if (checkout === "success") return `<div class="banner ok">Checkout complete. Your team turns on as soon as Stripe confirms it, usually within seconds. Refresh if it still says pending.</div>`;
  if (checkout === "cancelled") return `<div class="banner">Checkout was cancelled. Nothing was charged.</div>`;
  return "";
}

// The team fee includes some seats; each seat beyond them has its own price.
function teamTotal(pricing, seats) {
  return pricing.basePriceCents + Math.max(seats - pricing.includedSeats, 0) * pricing.seatPriceCents;
}

function initials(name, email) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || (email || "?")[0].toUpperCase();
}
function avClass(key) {
  let h = 0;
  for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ["", "av1", "av2", "av3", "av4"][h % 5];
}

function buyHTML(team, pricing) {
  const min = pricing?.minSeats || 2;
  const max = pricing?.maxSeats || 100;
  const seats = Math.max(team?.seats || 5, min);
  const fee = fmtMoney(pricing.basePriceCents, pricing.currency);
  const seat = fmtMoney(pricing.seatPriceCents, pricing.currency);
  return `
    ${checkoutNotice()}
    ${team ? `<div class="banner">Your team “${esc(team.name)}” is waiting for checkout to finish.</div>` : ""}
    <section class="card">
      <form id="team-buy" novalidate>
        <div class="card-pad">
          <h2>Start a team plan</h2>
          <p class="sub" style="margin-bottom:16px">One bill for your studio, firm or class. Each seat is a full AURA membership for one person.</p>
          <div class="form-row form-narrow">
            <div class="field"><label for="tb-name">Team name</label><input class="input" id="tb-name" name="name" maxlength="80" value="${esc(team?.name || "")}" placeholder="Your studio, firm or class"></div>
            <div class="field"><label for="tb-seats">Seats, including you</label><input class="input" id="tb-seats" name="seats" type="number" min="${min}" max="${max}" value="${seats}"></div>
          </div>
          <p class="muted" style="margin-top:14px">${fee} a ${pricing.interval} for the team, including ${pricing.includedSeats} seats, then ${seat} a ${pricing.interval} for each extra seat. You can change seats later in Billing.</p>
          <p style="margin-top:8px" id="team-total"></p>
        </div>
        <div class="card-foot"><button class="btn primary" type="submit">Continue to checkout</button></div>
      </form>
    </section>`;
}

function memberRow(m, team, canManage) {
  const you = m.userId === team.myUserId || m.isYou;
  const manageable = canManage && m.role !== "owner" && !you;
  return `
    <div class="mrow">
      <div class="who"><div class="avatar ${avClass(m.email)}" aria-hidden="true">${esc(initials(m.name, m.email))}</div><span><b>${esc(m.name || m.email)}${you ? ' <span class="muted" style="font-weight:400">(you)</span>' : ""}</b><small>${esc(m.email || "")}</small></span></div>
      <div class="role">${ROLE_LABEL[m.role] || "Member"}</div>
      <div class="meta">${m.joinedAt ? `Joined ${fmtDate(m.joinedAt)}` : ""}</div>
      <div class="act">${manageable ? `<button class="btn ghost icon" type="button" aria-label="Actions for ${esc(m.name || m.email)}" aria-haspopup="menu" data-member="${esc(m.userId)}">⋯</button>` : ""}</div>
    </div>`;
}

function inviteRow(i, canManage) {
  return `
    <div class="mrow">
      <div class="who"><div class="avatar av4" aria-hidden="true">${esc((i.email || "?")[0].toUpperCase())}</div><span><b>${esc(i.email)}</b><small>Expires ${fmtDate(i.expiresAt)}</small></span></div>
      <div class="role">${ROLE_LABEL[i.role] || "Member"}</div>
      <div class="meta">Invited ${fmtDate(i.createdAt)}</div>
      <div class="act">${canManage ? `<button class="btn ghost icon" type="button" aria-label="Actions for invite to ${esc(i.email)}" aria-haspopup="menu" data-invite="${esc(i.id)}" data-email="${esc(i.email)}" data-role="${esc(i.role || "member")}">⋯</button>` : ""}</div>
    </div>`;
}

function teamHTML(team) {
  const canManage = ["owner", "admin"].includes(team.role);
  const hasRoles = team.members.some((m) => m.role && !["owner", "member"].includes(m.role)) || team.rolesSupported;
  const free = team.seats - team.seatsUsed - team.invites.length;
  const status = team.active
    ? `<span class="badge ok">Active</span>`
    : `<span class="badge er">${esc(team.status)}</span>`;
  return `
    ${checkoutNotice()}
    ${team.active ? "" : `<div class="banner er"><div class="grow"><strong>Seats are off.</strong> The team's billing isn't active. ${["owner", "admin", "billing"].includes(team.role) ? 'Fix it in <a href="billing.html">Billing</a>.' : "Ask the team owner to fix billing."}</div></div>`}
    <section class="card">
      <div class="card-row">
        <div class="grow"><div style="display:flex;gap:8px;align-items:center"><h2>${esc(team.name)}</h2>${status}</div><div class="sub">${team.seatsUsed} of ${team.seats} seats used${team.invites.length ? ` · ${team.invites.length} invited` : ""}${team.currentPeriodEnd ? ` · ${team.cancelAtPeriodEnd ? "ends" : "renews"} ${fmtDate(team.currentPeriodEnd)}` : ""}</div>
          <div class="bar" style="max-width:320px"><div style="width:${Math.min(100, Math.round(((team.seatsUsed + team.invites.length) / Math.max(team.seats, 1)) * 100))}%"></div></div></div>
        ${canManage ? `<button class="btn primary" type="button" id="invite-open"${team.active && free > 0 ? "" : " disabled"}>Invite people</button>` : ""}
      </div>
    </section>
    ${canManage && team.active && free <= 0 ? `<p class="muted small">Every seat is taken or invited. Add seats in Billing, or revoke an invite.</p>` : ""}
    <div id="invite-result"></div>
    <section>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" aria-selected="true" data-tab="members">Members <span class="muted">${team.members.length}</span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="invites">Pending invites <span class="muted">${team.invites.length}</span></button>
      </div>
      <div data-panel="members">${team.members.map((m) => memberRow(m, team, canManage && (team.role === "owner" || m.role !== "admin"))).join("")}</div>
      <div data-panel="invites" hidden>${team.invites.length ? team.invites.map((i) => inviteRow(i, canManage)).join("") : `<div class="empty">No pending invites.</div>`}</div>
    </section>
    ${team.role === "owner" ? "" : `
    <section style="border-top:1px solid var(--ln);padding-top:20px;display:flex;align-items:center;gap:16px;flex-wrap:wrap">
      <div style="flex:1 1 280px"><h2 style="font-size:15px">Leave ${esc(team.name)}</h2><p class="muted" style="margin-top:2px">You lose the team seat. Your account and workspaces stay.</p></div>
      <button class="btn danger-text" type="button" id="team-leave">Leave team…</button>
    </section>`}
    <span hidden data-roles="${hasRoles ? 1 : 0}"></span>`;
}

// Invite email can land in spam, so the link the inviter copies is the main path.
function showInviteLink(res) {
  const el = document.getElementById("invite-result");
  el.innerHTML = `
    <section class="card card-pad">
      <h2>Send ${esc(res.invite.email)} this link</h2>
      <p class="sub" style="margin-bottom:12px">By chat, text or your own email. It works once, only for that address, until ${fmtDate(res.invite.expiresAt)}.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input mono" style="flex:1 1 280px" readonly value="${esc(res.inviteUrl)}" aria-label="Invite link"><button class="btn primary" type="button" data-copy>Copy link</button></div>
      <p class="small muted" style="margin-top:10px">${res.emailSent ? "We also emailed it, but it may land in spam." : "We couldn't email it, so this link is the only way in."}</p>
    </section>`;
  const input = el.querySelector("input");
  input.addEventListener("focus", () => input.select());
  el.querySelector("[data-copy]").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(res.inviteUrl);
      e.currentTarget.textContent = "Copied";
      toast("Invite link copied.");
    } catch {
      input.select();
    }
  });
  el.scrollIntoView({ block: "nearest" });
}

async function sendInvite(team, email, role) {
  const body = { email };
  if (role && role !== "member") body.role = role;
  return api(`/api/teams/${team.id}/invites`, { method: "POST", body });
}

function inviteDialog(team, hasRoles, reload) {
  const roles = team.role === "owner" ? ["member", "billing", "admin"] : ["member", "billing"];
  return dialog({
    title: "Invite to " + team.name,
    body: "They'll get a link to join. You'll also get the link to send yourself.",
    html: `
      <div class="form">
        <div class="field"><label for="inv-email">Email</label><input class="input" id="inv-email" type="email" placeholder="name@company.com" autocomplete="off"></div>
        ${hasRoles ? `<div class="field"><label for="inv-role">Role</label><select class="input" id="inv-role">${roles.map((r) => `<option value="${r}">${ROLE_LABEL[r]} · ${ROLE_HELP[r]}</option>`).join("")}</select></div>` : ""}
      </div>`,
    okLabel: "Send invite",
    onConfirm: async (root) => {
      const email = root.querySelector("#inv-email").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter an email like name@company.com.");
      const res = await sendInvite(team, email, root.querySelector("#inv-role")?.value);
      await reload();
      showInviteLink(res);
    },
  });
}

function bind(el, team, reload) {
  const hasRoles = el.querySelector("[data-roles]")?.dataset.roles === "1";
  el.querySelectorAll("[data-tab]").forEach((t) =>
    t.addEventListener("click", () => {
      el.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === t)));
      el.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== t.dataset.tab));
    })
  );
  el.querySelector("#invite-open")?.addEventListener("click", () => inviteDialog(team, hasRoles, reload));

  el.querySelectorAll("[data-member]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const m = team.members.find((x) => x.userId === b.dataset.member);
      const items = [];
      if (hasRoles) {
        const roles = team.role === "owner" ? ["admin", "billing", "member"] : ["billing", "member"];
        roles.filter((r) => r !== m.role).forEach((r) =>
          items.push({ label: `Make ${ROLE_LABEL[r].toLowerCase()}`, run: async () => {
            try {
              await api(`/api/teams/${team.id}/members/${encodeURIComponent(m.userId)}`, { method: "PATCH", body: { role: r } });
              toast(`${m.name || m.email} is now ${ROLE_LABEL[r].toLowerCase()}.`);
              reload();
            } catch (err) { toast(err.message, { error: true }); }
          } })
        );
      }
      items.push({ label: "Remove from team…", danger: true, run: () =>
        dialog({
          title: `Remove ${m.name || m.email}?`,
          body: "They lose access to AURA through this team right away. Their own workspaces stay with them. The seat becomes free to reassign.",
          okLabel: "Remove",
          danger: true,
          onConfirm: () => api(`/api/teams/${team.id}/members/${encodeURIComponent(m.userId)}`, { method: "DELETE" }),
        }).then((ok) => { if (ok) { toast(`${m.name || m.email} removed.`); reload(); } })
      });
      openMenu(b, items);
    })
  );

  // Only a hash of each link is stored, so "New link" re-invites the same address:
  // the old link stops working and a fresh one is shown.
  el.querySelectorAll("[data-invite]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      openMenu(b, [
        { label: "New link", run: async () => {
          try { showInviteLink(await sendInvite(team, b.dataset.email, b.dataset.role)); } catch (err) { toast(err.message, { error: true }); }
        } },
        { label: "Revoke invite", danger: true, run: async () => {
          try {
            await api(`/api/teams/${team.id}/invites/${encodeURIComponent(b.dataset.invite)}`, { method: "DELETE" });
            toast("Invite revoked.");
            reload();
          } catch (err) { toast(err.message, { error: true }); }
        } },
      ]);
    })
  );

  el.querySelector("#team-leave")?.addEventListener("click", () =>
    dialog({
      title: `Leave ${team.name}?`,
      body: "You lose the team seat now. Unless you have your own membership, Ask AURA and engine sign-in stop.",
      okLabel: "Leave team",
      danger: true,
      onConfirm: () => api("/api/teams/leave", { method: "POST" }),
    }).then((ok) => { if (ok) location.reload(); })
  );
}

export async function initTeam() {
  const el = document.getElementById("team");
  if (!el) return;
  loadAccountCached().then((a) => a && renderPastDueBanner(a, document.querySelector("[data-pastdue]")));

  const reload = async () => {
    let team;
    try {
      ({ team } = await api("/api/teams/me"));
    } catch (e) {
      // No status: the team routes aren't behind the gateway yet (its CORS-less
      // 403 reaches the page as a network error). With a status, it's a real error.
      if (e.status) {
        el.innerHTML = `<section class="card card-pad">Couldn't load your team: ${esc(e.message)}. Refresh to try again.</section>`;
        return;
      }
      document.querySelector("[data-page-sub]").textContent = "Give your studio, firm or class seats on one bill.";
      el.innerHTML = OPEN_SOON;
      return;
    }
    if (!team || team.status === "onboarding") {
      document.querySelector("[data-page-sub]").textContent = "Give your studio, firm or class seats on one bill.";
      let pricing;
      try {
        pricing = await api("/api/teams/pricing");
      } catch {
        // No team prices in Stripe yet: nothing to buy, so don't offer a checkout that would fail.
        el.innerHTML = OPEN_SOON;
        return;
      }
      el.innerHTML = buyHTML(team, pricing);
      const seats = el.querySelector("#tb-seats");
      const total = () => {
        const n = Number(seats.value);
        el.querySelector("#team-total").innerHTML = n
          ? `<b>${fmtMoney(teamTotal(pricing, n), pricing.currency)} a ${pricing.interval}</b> for ${n} seats`
          : "";
      };
      seats.addEventListener("input", total);
      total();
      el.querySelector("#team-buy").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = el.querySelector("#tb-name");
        fieldError(name, ""); fieldError(seats, "");
        if (!name.value.trim()) return fieldError(name, "Give your team a name.");
        const n = Number(seats.value);
        if (!(n >= (pricing.minSeats || 2) && n <= (pricing.maxSeats || 100))) return fieldError(seats, `Choose between ${pricing.minSeats || 2} and ${pricing.maxSeats || 100} seats.`);
        const restore = busy(e.submitter, "Opening checkout…");
        try {
          const { url } = await api("/api/teams/checkout", { method: "POST", body: { name: name.value.trim(), seats: n } });
          if (!url) throw new Error("Checkout didn't return a link. Please try again.");
          location.href = url;
        } catch (err) {
          restore();
          fieldError(seats, err.message);
        }
      });
      return;
    }
    if (team.role !== "owner" && team.role !== "admin") {
      document.querySelector("[data-page-sub]").textContent = `You have a seat on ${team.name}${team.ownerName ? `, owned by ${team.ownerName}` : ""}.`;
    }
    team.members ||= [];
    team.invites ||= [];
    el.innerHTML = teamHTML(team);
    bind(el, team, reload);
  };
  await reload();
}
